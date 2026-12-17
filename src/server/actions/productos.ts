"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { requireBazarRole } from "@/lib/tenant";
import {
  calcularNuevoStock,
  cantidadDelMovimiento,
} from "@/lib/inventario";
import {
  ajusteInventarioSchema,
  createProductoSchema,
  updateProductoSchema,
} from "@/lib/validations/productos";
import {
  archivoDesdeFormulario,
  borrarImagen,
  guardarImagen,
  validarImagen,
} from "@/server/uploads";
import type { ActionResult } from "@/server/actions/bazares";
import { generarSkuAleatorio } from "@/lib/sku";

/**
 * Productos e inventario (por bazar).
 * - Mutaciones: solo ADMIN_BAZAR (el EMPLEADO consulta y vende; no toca stock).
 * - Toda query filtra por el bazarId de la sesión (nunca del cliente),
 *   y la lectura por id usa findFirst({ id, bazarId }): si es de otro bazar
 *   devuelve "no encontrado" sin confirmar su existencia.
 * - El stock solo cambia vía ajuste/alta con StockMovement + AuditLog en transacción.
 */

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function opcional(valor: string | undefined): string | undefined {
  return valor && valor !== "" ? valor : undefined;
}

function errorDeValidacion(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): ActionResult {
  const { fieldErrors } = error.flatten();
  const limpios: Record<string, string[]> = {};
  for (const [campo, mensajes] of Object.entries(fieldErrors)) {
    if (mensajes && mensajes.length > 0) limpios[campo] = mensajes;
  }
  return { ok: false, error: "Revisá los datos marcados.", fieldErrors: limpios };
}

function esErrorUnico(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

function revalidarProductos(productoId?: string) {
  revalidatePath("/app");
  revalidatePath("/app/productos");
  revalidatePath("/app/productos/alertas");
  revalidatePath("/app/productos/movimientos");
  if (productoId) revalidatePath(`/app/productos/${productoId}`);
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

async function soloAdminBazar() {
  return requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
}

function leerFormularioBase(formData: FormData) {
  return {
    name: texto(formData, "name"),
    sku: texto(formData, "sku"),
    barcode: texto(formData, "barcode"),
    category: texto(formData, "category"),
    description: texto(formData, "description"),
    purchasePrice: texto(formData, "purchasePrice"),
    salePrice: texto(formData, "salePrice"),
    minStock: texto(formData, "minStock"),
    unit: texto(formData, "unit"),
  };
}

// ---------- Alta ----------

export async function createProducto(
  formData: FormData,
): Promise<ActionResult<{ productoId: string }>> {
  const ctx = await soloAdminBazar();
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = createProductoSchema.safeParse({
    ...leerFormularioBase(formData),
    stock: texto(formData, "stock"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const imagen = archivoDesdeFormulario(formData, "image");
  if (imagen) {
    const problema = validarImagen(imagen);
    if (problema) {
      return { ok: false, error: problema, fieldErrors: { image: [problema] } };
    }
  }

  let imageUrl: string | undefined;
  if (imagen) imageUrl = await guardarImagen(imagen, ["productos", bazar.id]);

  const stockInicial = new Decimal(datos.stock);
  // SKU manual o automático (8 caracteres); si el automático colisiona, se reintenta.
  const skuEsAutomatico = !datos.sku;
  let skuParaCrear = datos.sku || generarSkuAleatorio();

  for (let intento = 0; intento < 5; intento++) {
   try {
    const producto = await prisma.$transaction(async (tx) => {
      const creado = await tx.product.create({
        data: {
          bazarId: bazar.id,
          name: datos.name,
          sku: skuParaCrear,
          barcode: opcional(datos.barcode),
          category: datos.category || "General",
          description: opcional(datos.description),
          purchasePrice: new Decimal(datos.purchasePrice),
          salePrice: new Decimal(datos.salePrice),
          stock: stockInicial,
          minStock: new Decimal(datos.minStock),
          unit: datos.unit || "unidad",
          imageUrl,
        },
      });

      if (stockInicial.greaterThan(0)) {
        await tx.stockMovement.create({
          data: {
            bazarId: bazar.id,
            productId: creado.id,
            type: "ENTRADA",
            quantity: stockInicial,
            previousStock: new Decimal(0),
            newStock: stockInicial,
            reason: "Stock inicial",
            referenceType: "ALTA_PRODUCTO",
            referenceId: creado.id,
            userId: user.id,
          },
        });
      }

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "PRODUCTO_CREADO",
        entity: "Product",
        entityId: creado.id,
        metadata: { sku: creado.sku },
      });

      return creado;
    });

    revalidarProductos(producto.id);
    return { ok: true, data: { productoId: producto.id } };
   } catch (e) {
    if (esErrorUnico(e) && skuEsAutomatico && intento < 4) {
      skuParaCrear = generarSkuAleatorio();
      continue;
    }
    await borrarImagen(imageUrl);
    if (esErrorUnico(e)) {
      return { ok: false, error: "Ya existe un producto con ese SKU en este bazar." };
    }
    console.error("[productos] createProducto", e);
    return { ok: false, error: "No se pudo crear el producto. Intentá de nuevo." };
   }
  }
  return { ok: false, error: "No se pudo generar un SKU único. Intentá de nuevo." };
}

// ---------- Edición (sin tocar stock) ----------

export async function updateProducto(
  productoId: string,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await soloAdminBazar();
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = updateProductoSchema.safeParse(leerFormularioBase(formData));
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const existente = await prisma.product.findFirst({
    where: { id: productoId, bazarId: bazar.id },
  });
  if (!existente) return { ok: false, error: "El producto no existe en este bazar." };

  const imagen = archivoDesdeFormulario(formData, "image");
  if (imagen) {
    const problema = validarImagen(imagen);
    if (problema) {
      return { ok: false, error: problema, fieldErrors: { image: [problema] } };
    }
  }

  let imageUrl: string | undefined;
  if (imagen) imageUrl = await guardarImagen(imagen, ["productos", bazar.id]);

  // SKU vacío al editar = conservar el actual (no se borra el código).
  const skuFinal = datos.sku || existente.sku;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: existente.id },
        data: {
          name: datos.name,
          sku: skuFinal,
          barcode: opcional(datos.barcode),
          category: datos.category || "General",
          description: opcional(datos.description),
          purchasePrice: new Decimal(datos.purchasePrice),
          salePrice: new Decimal(datos.salePrice),
          minStock: new Decimal(datos.minStock),
          unit: datos.unit || "unidad",
          ...(imageUrl ? { imageUrl } : {}),
        },
      });

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "PRODUCTO_ACTUALIZADO",
        entity: "Product",
        entityId: existente.id,
        metadata: { sku: skuFinal },
      });
    });

    if (imageUrl) await borrarImagen(existente.imageUrl);
    revalidarProductos(existente.id);
    return { ok: true };
  } catch (e) {
    await borrarImagen(imageUrl);
    if (esErrorUnico(e)) {
      return { ok: false, error: "Ya existe otro producto con ese SKU en este bazar." };
    }
    console.error("[productos] updateProducto", e);
    return { ok: false, error: "No se pudo guardar el producto. Intentá de nuevo." };
  }
}

// ---------- Activar / desactivar ----------

export async function setProductoActivo(
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await soloAdminBazar();
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const productoId = texto(formData, "productoId");
  const activo = texto(formData, "activo") === "true";
  if (!productoId) return { ok: false, error: "Datos inválidos." };

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const producto = await tx.product.findFirst({
        where: { id: productoId, bazarId: bazar.id },
      });
      if (!producto) return { error: "El producto no existe en este bazar." };

      await tx.product.update({
        where: { id: producto.id },
        data: { isActive: activo },
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: activo ? "PRODUCTO_ACTIVADO" : "PRODUCTO_DESACTIVADO",
        entity: "Product",
        entityId: producto.id,
        metadata: { sku: producto.sku },
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarProductos(productoId);
    return { ok: true };
  } catch (e) {
    console.error("[productos] setProductoActivo", e);
    return { ok: false, error: "No se pudo actualizar el producto. Intentá de nuevo." };
  }
}

// ---------- Ajuste manual de inventario ----------

export async function ajustarInventario(
  productoId: string,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await soloAdminBazar();
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = ajusteInventarioSchema.safeParse({
    tipo: texto(formData, "tipo"),
    cantidad: texto(formData, "cantidad"),
    reason: texto(formData, "reason"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const { tipo, reason } = parsed.data;
  const cantidad = new Decimal(parsed.data.cantidad);

  if (tipo !== "AJUSTE" && cantidad.lessThanOrEqualTo(0)) {
    return {
      ok: false,
      error: "La cantidad debe ser mayor a 0 para entradas y salidas.",
      fieldErrors: { cantidad: ["Debe ser mayor a 0"] },
    };
  }
  if ((tipo === "SALIDA" || tipo === "AJUSTE") && !reason) {
    return {
      ok: false,
      error: "Indicá el motivo (merma, error de conteo, robo…).",
      fieldErrors: { reason: ["El motivo es obligatorio"] },
    };
  }

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const producto = await tx.product.findFirst({
        where: { id: productoId, bazarId: bazar.id },
      });
      if (!producto) return { error: "El producto no existe en este bazar." };

      let nuevoStock: Decimal;
      try {
        nuevoStock = calcularNuevoStock(producto.stock, tipo, cantidad);
      } catch (e) {
        return {
          error:
            e instanceof Error ? e.message : "No se pudo calcular el nuevo stock.",
        };
      }

      await tx.product.update({
        where: { id: producto.id },
        data: { stock: nuevoStock },
      });

      await tx.stockMovement.create({
        data: {
          bazarId: bazar.id,
          productId: producto.id,
          type: tipo,
          quantity: cantidadDelMovimiento(producto.stock, tipo, cantidad, nuevoStock),
          previousStock: producto.stock,
          newStock: nuevoStock,
          reason: opcional(reason),
          referenceType: "AJUSTE_MANUAL",
          userId: user.id,
        },
      });

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "INVENTARIO_AJUSTADO",
        entity: "Product",
        entityId: producto.id,
        metadata: {
          tipo,
          cantidad: cantidad.toString(),
          stockAnterior: producto.stock.toString(),
          stockNuevo: nuevoStock.toString(),
        },
      });

      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarProductos(productoId);
    return { ok: true };
  } catch (e) {
    console.error("[productos] ajustarInventario", e);
    return { ok: false, error: "No se pudo ajustar el inventario. Intentá de nuevo." };
  }
}
