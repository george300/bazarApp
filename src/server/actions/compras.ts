"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { requireBazarRole } from "@/lib/tenant";
import { anularCompraSchema, createCompraSchema } from "@/lib/validations/compras";
import type { ActionResult } from "@/server/actions/bazares";
import { generarSkuAleatorio } from "@/lib/sku";

/**
 * Compras / ingreso de mercadería (por bazar). Solo ADMIN_BAZAR.
 * Al confirmar, en UNA transacción: compra + ítems, suba de stock con su
 * movimiento, actualización del costo del producto y egreso de caja.
 * Todo filtrado por el bazarId de la sesión.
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
  return { ok: false, error: "Revisá los datos de la compra.", fieldErrors: limpios };
}

function revalidarCompras(compraId?: string) {
  revalidatePath("/app");
  revalidatePath("/app/compras");
  revalidatePath("/app/proveedores");
  revalidatePath("/app/productos");
  revalidatePath("/app/caja");
  if (compraId) revalidatePath(`/app/compras/${compraId}`);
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

class CompraRechazadaError extends Error {}

function esErrorUnico(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

// ---------- Registrar compra ----------

export async function createCompra(
  input: unknown,
): Promise<ActionResult<{ compraId: string }>> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para registrar compras." };
  const { bazar, user } = ctx;

  const parsed = createCompraSchema.safeParse(input);
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  try {
    const compra = await prisma.$transaction(async (tx) => {
      // Proveedor: existente del bazar o nombre libre (snapshot).
      let supplierId: string | null = null;
      let supplierName = (datos.supplierName ?? "").trim();
      if (datos.supplierId) {
        const proveedor = await tx.supplier.findFirst({
          where: { id: datos.supplierId, bazarId: bazar.id, isActive: true },
        });
        if (!proveedor) {
          throw new CompraRechazadaError("El proveedor elegido no existe en este bazar.");
        }
        supplierId = proveedor.id;
        supplierName = proveedor.name;
      }
      if (!supplierName) {
        throw new CompraRechazadaError("Indicá el nombre del proveedor.");
      }

      const fecha = new Date(`${datos.date}T12:00:00.000Z`);
      const total = datos.items.reduce(
        (acc, item) => acc.plus(new Decimal(item.unitCost).mul(item.quantity)),
        new Decimal(0),
      );

      const creada = await tx.purchase.create({
        data: {
          bazarId: bazar.id,
          supplierId,
          supplierName,
          date: fecha,
          status: "REGISTRADA",
          total,
          notes: datos.notes || null,
          createdById: user.id,
        },
      });

      interface LineaResuelta {
        productId: string;
        productName: string;
        quantity: Decimal;
        unitCost: Decimal;
        subtotal: Decimal;
      }
      interface StockPendiente {
        productId: string;
        stockAnterior: Decimal;
        cantidadTotal: Decimal;
        ultimoCosto: Decimal;
        esNuevo: boolean;
      }

      const lineas: LineaResuelta[] = [];
      const pendientes = new Map<string, StockPendiente>();

      for (const item of datos.items) {
        const quantity = new Decimal(item.quantity);
        const unitCost = new Decimal(item.unitCost);
        const subtotal = unitCost.mul(quantity);

        if (item.productId) {
          let pendiente = pendientes.get(item.productId);
          if (!pendiente) {
            const producto = await tx.product.findFirst({
              where: { id: item.productId, bazarId: bazar.id },
              select: { id: true, name: true, stock: true },
            });
            if (!producto) {
              throw new CompraRechazadaError(
                "Un producto de la compra no existe en este bazar.",
              );
            }
            pendiente = {
              productId: producto.id,
              stockAnterior: producto.stock,
              cantidadTotal: new Decimal(0),
              ultimoCosto: unitCost,
              esNuevo: false,
            };
            pendientes.set(producto.id, pendiente);
            lineas.push({
              productId: producto.id,
              productName: producto.name,
              quantity,
              unitCost,
              subtotal,
            });
          } else {
            lineas.push({
              productId: pendiente.productId,
              productName: "",
              quantity,
              unitCost,
              subtotal,
            });
          }
          pendiente.cantidadTotal = pendiente.cantidadTotal.plus(quantity);
          pendiente.ultimoCosto = unitCost;
        } else {
          // Producto nuevo: nace con el stock de esta compra.
          const nuevo = await tx.product.create({
            data: {
              bazarId: bazar.id,
              name: item.newName as string,
              sku: item.newSku || generarSkuAleatorio(),
              category: item.newCategory || "General",
              purchasePrice: unitCost,
              salePrice: new Decimal(item.newSalePrice as number),
              stock: quantity,
              minStock: new Decimal(0),
              unit: "unidad",
            },
          });
          pendientes.set(nuevo.id, {
            productId: nuevo.id,
            stockAnterior: new Decimal(0),
            cantidadTotal: quantity,
            ultimoCosto: unitCost,
            esNuevo: true,
          });
          lineas.push({
            productId: nuevo.id,
            productName: nuevo.name,
            quantity,
            unitCost,
            subtotal,
          });
        }
      }

      // Completar nombres faltantes en líneas repetidas del mismo producto.
      const nombres = new Map<string, string>();
      for (const l of lineas) {
        if (l.productName && !nombres.has(l.productId)) {
          nombres.set(l.productId, l.productName);
        }
      }
      await tx.purchaseItem.createMany({
        data: lineas.map((l) => ({
          bazarId: bazar.id,
          purchaseId: creada.id,
          productId: l.productId,
          productName: l.productName || nombres.get(l.productId) || "",
          quantity: l.quantity,
          unitCost: l.unitCost,
          subtotal: l.subtotal,
        })),
      });

      // Suba de stock + movimiento por producto.
      for (const pendiente of pendientes.values()) {
        const nuevoStock = pendiente.stockAnterior.plus(pendiente.cantidadTotal);

        if (!pendiente.esNuevo) {
          await tx.product.update({
            where: { id: pendiente.productId },
            data: {
              stock: nuevoStock,
              purchasePrice: pendiente.ultimoCosto,
              isActive: true,
            },
          });
        }

        await tx.stockMovement.create({
          data: {
            bazarId: bazar.id,
            productId: pendiente.productId,
            type: "ENTRADA",
            quantity: pendiente.cantidadTotal,
            previousStock: pendiente.stockAnterior,
            newStock: nuevoStock,
            reason: `Compra a ${supplierName}`,
            referenceType: "COMPRA",
            referenceId: creada.id,
            userId: user.id,
          },
        });
      }

      // Egreso de caja por el pago de la compra.
      if (total.greaterThan(0)) {
        await tx.cashMovement.create({
          data: {
            bazarId: bazar.id,
            type: "EGRESO",
            categoryName: "Compras",
            amount: total,
            description: `Compra a ${supplierName}`,
            paymentMethod: datos.paymentMethod,
            referenceType: "COMPRA",
            referenceId: creada.id,
            date: fecha,
            userId: user.id,
          },
        });
      }

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "COMPRA_CREADA",
        entity: "Purchase",
        entityId: creada.id,
        metadata: {
          proveedor: supplierName,
          total: total.toString(),
          items: String(lineas.length),
        },
      });

      return creada;
    });

    revalidarCompras(compra.id);
    return { ok: true, data: { compraId: compra.id } };
  } catch (e) {
    if (e instanceof CompraRechazadaError) {
      return { ok: false, error: e.message };
    }
    if (esErrorUnico(e)) {
      return {
        ok: false,
        error: "Un SKU de un producto nuevo ya existe en este bazar. Revisá los ítems.",
      };
    }
    console.error("[compras] createCompra", e);
    return { ok: false, error: "No se pudo registrar la compra. Intentá de nuevo." };
  }
}

// ---------- Anular compra (solo ADMIN_BAZAR) ----------

export async function anularCompra(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para anular compras." };
  const { bazar, user } = ctx;

  const parsed = anularCompraSchema.safeParse({
    compraId: texto(formData, "compraId"),
    reason: texto(formData, "reason"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const { compraId, reason } = parsed.data;

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const compra = await tx.purchase.findFirst({
        where: { id: compraId, bazarId: bazar.id },
      });
      if (!compra) return { error: "La compra no existe en este bazar." };
      if (compra.status === "ANULADA") return { error: "La compra ya está anulada." };

      const items = await tx.purchaseItem.findMany({
        where: { bazarId: bazar.id, purchaseId: compra.id },
      });

      // Validar TODOS los stocks antes de escribir (reversión completa o nada).
      const porProducto = new Map<string, Decimal>();
      for (const item of items) {
        if (!item.productId) continue;
        porProducto.set(
          item.productId,
          (porProducto.get(item.productId) ?? new Decimal(0)).plus(item.quantity),
        );
      }

      const stocks = new Map<string, Decimal>();
      for (const [productId, quantity] of porProducto) {
        const producto = await tx.product.findFirst({
          where: { id: productId, bazarId: bazar.id },
          select: { stock: true, name: true },
        });
        if (!producto) {
          return { error: "Un producto de la compra ya no existe en este bazar." };
        }
        if (producto.stock.lessThan(quantity)) {
          return {
            error: `No se puede anular: “${producto.name}” ya no tiene stock suficiente (${producto.stock.toString()} disponible).`,
          };
        }
        stocks.set(productId, producto.stock);
      }

      const egresoOriginal = await tx.cashMovement.findFirst({
        where: {
          bazarId: bazar.id,
          referenceType: "COMPRA",
          referenceId: compra.id,
          type: "EGRESO",
        },
        orderBy: { createdAt: "desc" },
        select: { paymentMethod: true },
      });

      await tx.purchase.update({
        where: { id: compra.id },
        data: { status: "ANULADA" },
      });

      for (const [productId, quantity] of porProducto) {
        const stockAnterior = stocks.get(productId) as Decimal;
        const nuevoStock = stockAnterior.minus(quantity);
        await tx.product.update({
          where: { id: productId },
          data: { stock: nuevoStock },
        });
        await tx.stockMovement.create({
          data: {
            bazarId: bazar.id,
            productId,
            type: "SALIDA",
            quantity,
            previousStock: stockAnterior,
            newStock: nuevoStock,
            reason: `Anulación de compra a ${compra.supplierName}: ${reason}`,
            referenceType: "ANULACION_COMPRA",
            referenceId: compra.id,
            userId: user.id,
          },
        });
      }

      if (compra.total.greaterThan(0)) {
        await tx.cashMovement.create({
          data: {
            bazarId: bazar.id,
            type: "INGRESO",
            categoryName: "Anulación de compra",
            amount: compra.total,
            description: `Anulación de compra a ${compra.supplierName}`,
            paymentMethod: egresoOriginal?.paymentMethod ?? "EFECTIVO",
            referenceType: "ANULACION_COMPRA",
            referenceId: compra.id,
            userId: user.id,
          },
        });
      }

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "COMPRA_ANULADA",
        entity: "Purchase",
        entityId: compra.id,
        metadata: { proveedor: compra.supplierName, motivo: reason },
      });

      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarCompras(compraId);
    return { ok: true };
  } catch (e) {
    console.error("[compras] anularCompra", e);
    return { ok: false, error: "No se pudo anular la compra. Intentá de nuevo." };
  }
}
