"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar, requireBazarRole } from "@/lib/tenant";
import { calcularSaldoCliente, esConsumidorFinal } from "@/lib/clientes-saldo";
import { obtenerOCrearConsumidorFinal } from "@/server/services/clientes.service";
import { anularVentaSchema, createVentaSchema } from "@/lib/validations/ventas";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Ventas / POS (por bazar).
 * - Cualquier usuario del bazar puede vender (ADMIN_BAZAR y EMPLEADO).
 * - Anular: solo ADMIN_BAZAR, con motivo y reversión completa.
 * - Precios, stock, cliente y totales se recalculan en el servidor:
 *   lo que manda el POS es solo una intención (ids + cantidades).
 * - Venta + items + stock + caja/fiado + auditoría van en UNA transacción.
 */

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function errorDeValidacion(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): ActionResult {
  const { fieldErrors } = error.flatten();
  const limpios: Record<string, string[]> = {};
  for (const [campo, mensajes] of Object.entries(fieldErrors)) {
    if (mensajes && mensajes.length > 0) limpios[campo] = mensajes;
  }
  return { ok: false, error: "Revisá los datos de la venta.", fieldErrors: limpios };
}

function revalidarVentas(ventaId?: string) {
  revalidatePath("/app");
  revalidatePath("/app/ventas");
  revalidatePath("/app/productos");
  revalidatePath("/app/clientes");
  revalidatePath("/app/caja");
  if (ventaId) revalidatePath(`/app/ventas/${ventaId}`);
}

type Tx = Prisma.TransactionClient;

async function auditar(
  tx: Tx,
  datos: {
    bazarId: string;
    userId: string;
    action: string;
    entity: string;
    entityId?: string;
    metadata?: Record<string, string>;
  },
) {
  await tx.auditLog.create({ data: datos });
}

class VentaRechazadaError extends Error {}

// ---------- Buscador de productos para el POS ----------

export interface ProductoPosDTO {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  category: string;
  salePrice: string;
  stock: string;
  unit: string;
  imageUrl: string | null;
}

export async function buscarProductosPOS(query: string): Promise<ProductoPosDTO[]> {
  const ctx = await getCurrentBazar().catch(() => null);
  if (!ctx) return [];
  const { bazar } = ctx;

  const q = query.trim();
  const productos = await prisma.product.findMany({
    where: {
      bazarId: bazar.id,
      isActive: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { sku: { contains: q, mode: "insensitive" as const } },
              { barcode: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 20,
  });

  return productos.map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    category: p.category,
    salePrice: p.salePrice.toString(),
    stock: p.stock.toString(),
    unit: p.unit,
    imageUrl: p.imageUrl,
  }));
}

// ---------- Confirmar venta ----------

export async function createVenta(
  input: unknown,
): Promise<ActionResult<{ ventaId: string; ticketNumber: number }>> {
  const ctx = await getCurrentBazar().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés una sesión de bazar válida." };
  const { bazar, user } = ctx;

  const parsed = createVentaSchema.safeParse(input);
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;
  const descuento = new Decimal(datos.discount);

  // Agrupar ítems repetidos por producto.
  const cantidades = new Map<string, Decimal>();
  for (const item of datos.items) {
    const cant = new Decimal(item.quantity);
    cantidades.set(item.productId, (cantidades.get(item.productId) ?? new Decimal(0)).plus(cant));
  }

  try {
    const venta = await prisma.$transaction(async (tx) => {
      // Cliente: si viene, debe ser DE ESTE bazar; si no viene, CONSUMIDOR FINAL.
      let cliente: { id: string; name: string; creditLimit: Decimal | null } | null = null;
      if (datos.customerId) {
        cliente = await tx.customer.findFirst({
          where: { id: datos.customerId, bazarId: bazar.id, isActive: true },
          select: { id: true, name: true, creditLimit: true },
        });
        if (!cliente) throw new VentaRechazadaError("El cliente no existe en este bazar.");
      }
      if (!cliente) {
        const consumidorFinal = await obtenerOCrearConsumidorFinal(bazar.id, tx);
        cliente = {
          id: consumidorFinal.id,
          name: consumidorFinal.name,
          creditLimit: new Decimal(0),
        };
      }
      if (datos.paymentMethod === "FIADO" && esConsumidorFinal(cliente.name)) {
        throw new VentaRechazadaError(
          "Una venta fiada necesita un cliente real, no Consumidor Final.",
        );
      }

      // Productos: leerlos TODOS y validar stock ANTES de escribir nada.
      const lineas: {
        productId: string;
        name: string;
        sku: string;
        quantity: Decimal;
        unitPrice: Decimal;
        costPrice: Decimal;
        subtotal: Decimal;
        stockAnterior: Decimal;
      }[] = [];

      for (const [productId, quantity] of cantidades) {
        const producto = await tx.product.findFirst({
          where: { id: productId, bazarId: bazar.id, isActive: true },
        });
        if (!producto) {
          throw new VentaRechazadaError("Un producto de la venta ya no está disponible.");
        }
        if (quantity.greaterThan(producto.stock)) {
          throw new VentaRechazadaError(
            `Stock insuficiente de “${producto.name}” (disponible: ${producto.stock.toString()}).`,
          );
        }
        lineas.push({
          productId: producto.id,
          name: producto.name,
          sku: producto.sku,
          quantity,
          unitPrice: producto.salePrice,
          costPrice: producto.purchasePrice,
          subtotal: producto.salePrice.mul(quantity),
          stockAnterior: producto.stock,
        });
      }

      const subtotal = lineas.reduce((acc, l) => acc.plus(l.subtotal), new Decimal(0));
      if (descuento.greaterThan(subtotal)) {
        throw new VentaRechazadaError("El descuento no puede superar el subtotal.");
      }
      const total = subtotal.minus(descuento);

      // Límite de fiado del cliente (si está seteado).
      if (datos.paymentMethod === "FIADO" && cliente?.creditLimit) {
        const entradas = await tx.customerLedgerEntry.findMany({
          where: { bazarId: bazar.id, customerId: cliente.id },
          select: { type: true, amount: true },
        });
        const saldoActual = calcularSaldoCliente(entradas);
        if (saldoActual.plus(total).greaterThan(cliente.creditLimit)) {
          throw new VentaRechazadaError(
            `El fiado supera el límite de crédito de ${cliente.name} (${cliente.creditLimit.toString()}).`,
          );
        }
      }

      // Ticket secuencial por bazar: incremento atómico dentro de la transacción
      // (si algo falla después, el contador también se revierte).
      // Auto-recuperación: si el contador quedó detrás de ventas ya cargadas
      // (ej: datos insertados por fuera del flujo), se salta al siguiente libre.
      const bazarActualizado = await tx.bazar.update({
        where: { id: bazar.id },
        data: { nextSaleNumber: { increment: 1 } },
        select: { nextSaleNumber: true },
      });
      let ticketNumber = bazarActualizado.nextSaleNumber - 1;
      const maximo = await tx.sale.aggregate({
        where: { bazarId: bazar.id },
        _max: { ticketNumber: true },
      });
      const ticketMaximo = maximo._max.ticketNumber ?? 0;
      if (ticketNumber <= ticketMaximo) {
        ticketNumber = ticketMaximo + 1;
        await tx.bazar.update({
          where: { id: bazar.id },
          data: { nextSaleNumber: ticketNumber + 1 },
        });
      }

      const creada = await tx.sale.create({
        data: {
          bazarId: bazar.id,
          ticketNumber,
          customerId: cliente?.id ?? null,
          sellerId: user.id,
          status: "COMPLETADA",
          paymentMethod: datos.paymentMethod,
          subtotal,
          discount: descuento,
          total,
          notes: datos.notes || null,
        },
      });

      await tx.saleItem.createMany({
        data: lineas.map((l) => ({
          bazarId: bazar.id,
          saleId: creada.id,
          productId: l.productId,
          productName: l.name,
          sku: l.sku,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          costPrice: l.costPrice,
          subtotal: l.subtotal,
        })),
      });

      // Descontar stock de forma atómica por fila (condición stock >= cantidad:
      // si otra venta ganó la carrera, count = 0 y se aborta todo).
      for (const l of lineas) {
        const actualizado = await tx.product.updateMany({
          where: { id: l.productId, bazarId: bazar.id, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity } },
        });
        if (actualizado.count === 0) {
          throw new VentaRechazadaError(
            `Stock insuficiente de “${l.name}” al confirmar la venta.`,
          );
        }

        const productoFinal = await tx.product.findUnique({
          where: { id: l.productId },
          select: { stock: true },
        });

        await tx.stockMovement.create({
          data: {
            bazarId: bazar.id,
            productId: l.productId,
            type: "SALIDA",
            quantity: l.quantity,
            previousStock: l.stockAnterior,
            newStock: productoFinal?.stock ?? l.stockAnterior.minus(l.quantity),
            reason: `Venta #${ticketNumber}`,
            referenceType: "VENTA",
            referenceId: creada.id,
            userId: user.id,
          },
        });
      }

      // Caja (efectivo/transferencia) o cuenta corriente (fiado).
      if (total.greaterThan(0)) {
        if (datos.paymentMethod === "FIADO") {
          await tx.customerLedgerEntry.create({
            data: {
              bazarId: bazar.id,
              customerId: cliente?.id as string,
              type: "CARGO_FIADO",
              amount: total,
              saleId: creada.id,
              notes: `Venta #${ticketNumber}`,
              userId: user.id,
            },
          });
        } else {
          await tx.cashMovement.create({
            data: {
              bazarId: bazar.id,
              type: "INGRESO",
              categoryName: "Ventas",
              amount: total,
              description: `Venta #${ticketNumber}`,
              paymentMethod: datos.paymentMethod,
              referenceType: "VENTA",
              referenceId: creada.id,
              userId: user.id,
            },
          });
        }
      }

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "VENTA_CREADA",
        entity: "Sale",
        entityId: creada.id,
        metadata: {
          ticket: String(ticketNumber),
          metodo: datos.paymentMethod,
          total: total.toString(),
        },
      });

      return { id: creada.id, ticketNumber };
    });

    revalidarVentas(venta.id);
    return { ok: true, data: { ventaId: venta.id, ticketNumber: venta.ticketNumber } };
  } catch (e) {
    if (e instanceof VentaRechazadaError) {
      return { ok: false, error: e.message };
    }
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      console.error("[ventas] createVenta ticket duplicado", e);
      return {
        ok: false,
        error: "Se generó un número de ticket duplicado. Volvé a intentarlo.",
      };
    }
    console.error("[ventas] createVenta", e);
    return { ok: false, error: "No se pudo confirmar la venta. Intentá de nuevo." };
  }
}

// ---------- Anular venta (solo ADMIN_BAZAR) ----------

export async function anularVenta(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para anular ventas." };
  const { bazar, user } = ctx;

  const parsed = anularVentaSchema.safeParse({
    ventaId: texto(formData, "ventaId"),
    reason: texto(formData, "reason"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const { ventaId, reason } = parsed.data;

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const venta = await tx.sale.findFirst({
        where: { id: ventaId, bazarId: bazar.id },
      });
      if (!venta) return { error: "La venta no existe en este bazar." };
      if (venta.status === "ANULADA") return { error: "La venta ya está anulada." };

      const items = await tx.saleItem.findMany({
        where: { bazarId: bazar.id, saleId: venta.id },
      });

      await tx.sale.update({
        where: { id: venta.id },
        data: {
          status: "ANULADA",
          annulledById: user.id,
          annulledAt: new Date(),
          annulmentReason: reason,
        },
      });

      // Reversión de stock por producto (agrupando ítems repetidos).
      const porProducto = new Map<string, Decimal>();
      for (const item of items) {
        if (!item.productId) continue;
        porProducto.set(
          item.productId,
          (porProducto.get(item.productId) ?? new Decimal(0)).plus(item.quantity),
        );
      }

      for (const [productId, quantity] of porProducto) {
        const producto = await tx.product.findFirst({
          where: { id: productId, bazarId: bazar.id },
          select: { stock: true },
        });
        if (!producto) continue;

        const nuevoStock = producto.stock.plus(quantity);
        await tx.product.update({
          where: { id: productId },
          data: { stock: nuevoStock },
        });
        await tx.stockMovement.create({
          data: {
            bazarId: bazar.id,
            productId,
            type: "ENTRADA",
            quantity,
            previousStock: producto.stock,
            newStock: nuevoStock,
            reason: `Anulación venta #${venta.ticketNumber}: ${reason}`,
            referenceType: "ANULACION_VENTA",
            referenceId: venta.id,
            userId: user.id,
          },
        });
      }

      // Reversión económica: egreso de caja, o nota de crédito en el fiado.
      if (venta.total.greaterThan(0)) {
        if (venta.paymentMethod === "FIADO" && venta.customerId) {
          await tx.customerLedgerEntry.create({
            data: {
              bazarId: bazar.id,
              customerId: venta.customerId,
              type: "ANULACION_FIADO",
              amount: venta.total,
              saleId: venta.id,
              notes: `Anulación venta #${venta.ticketNumber}`,
              userId: user.id,
            },
          });
        } else if (venta.paymentMethod !== "FIADO") {
          await tx.cashMovement.create({
            data: {
              bazarId: bazar.id,
              type: "EGRESO",
              categoryName: "Anulación de venta",
              amount: venta.total,
              description: `Anulación venta #${venta.ticketNumber}`,
              paymentMethod: venta.paymentMethod,
              referenceType: "ANULACION_VENTA",
              referenceId: venta.id,
              userId: user.id,
            },
          });
        }
      }

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "VENTA_ANULADA",
        entity: "Sale",
        entityId: venta.id,
        metadata: { ticket: String(venta.ticketNumber), motivo: reason },
      });

      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarVentas(ventaId);
    return { ok: true };
  } catch (e) {
    console.error("[ventas] anularVenta", e);
    return { ok: false, error: "No se pudo anular la venta. Intentá de nuevo." };
  }
}
