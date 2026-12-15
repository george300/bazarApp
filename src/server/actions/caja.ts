"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { requireBazarRole } from "@/lib/tenant";
import {
  rangoDiaEnZona,
  resumirMovimientosDia,
  saldoBanco,
  saldoEfectivoAcumulado,
} from "@/lib/caja";
import { CATEGORIAS_SEMILLA } from "@/lib/caja";
import {
  cerrarCajaSchema,
  createCategoriaSchema,
  createMovimientoCajaSchema,
} from "@/lib/validations/caja";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Caja diaria (por bazar): movimientos manuales, categorías configurables
 * y cierre diario con arqueo. Solo ADMIN_BAZAR muta; todo con bazarId de sesión.
 * Ventas/compras/fiado ya dejan sus CashMovement desde sus módulos:
 * el cierre los incluye sin duplicar (se calcula desde CashMovement).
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
  return { ok: false, error: "Revisá los datos marcados.", fieldErrors: limpios };
}

function esErrorUnico(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

function revalidarCaja() {
  revalidatePath("/app");
  revalidatePath("/app/caja");
  revalidatePath("/app/caja/cierre");
  revalidatePath("/app/caja/categorias");
  revalidatePath("/app/caja/movimientos");
  revalidatePath("/app/banco");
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

async function asegurarSemillasEnTx(tx: Tx, bazarId: string) {
  const existentes = await tx.cashCategory.count({ where: { bazarId } });
  if (existentes > 0) return;
  await tx.cashCategory.createMany({
    data: CATEGORIAS_SEMILLA.map((c) => ({ bazarId, name: c.name, type: c.type })),
    skipDuplicates: true,
  });
}

// ---------- Movimiento manual de caja ----------

export async function createMovimientoCaja(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = createMovimientoCajaSchema.safeParse({
    tipo: texto(formData, "tipo"),
    categoryId: texto(formData, "categoryId") || null,
    monto: texto(formData, "monto"),
    descripcion: texto(formData, "descripcion"),
    paymentMethod: texto(formData, "paymentMethod"),
    fecha: texto(formData, "fecha"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const monto = new Decimal(datos.monto);
  if (monto.lessThanOrEqualTo(0)) {
    return {
      ok: false,
      error: "El monto debe ser mayor a 0.",
      fieldErrors: { monto: ["Debe ser mayor a 0"] },
    };
  }

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      await asegurarSemillasEnTx(tx, bazar.id);

      let categoria: { id: string; name: string } | null = null;
      if (datos.categoryId) {
        categoria = await tx.cashCategory.findFirst({
          where: {
            id: datos.categoryId,
            bazarId: bazar.id,
            type: datos.tipo,
            isActive: true,
          },
          select: { id: true, name: true },
        });
        if (!categoria) {
          return { error: "La categoría elegida no existe o está desactivada en este bazar." };
        }
      } else {
        const nombreDefault = datos.tipo === "INGRESO" ? "Otros ingresos" : "Gastos generales";
        categoria = await tx.cashCategory.findFirst({
          where: { bazarId: bazar.id, type: datos.tipo, name: nombreDefault },
          select: { id: true, name: true },
        });
        if (!categoria) {
          categoria = await tx.cashCategory.create({
            data: { bazarId: bazar.id, name: nombreDefault, type: datos.tipo },
            select: { id: true, name: true },
          });
        }
      }

      const creado = await tx.cashMovement.create({
        data: {
          bazarId: bazar.id,
          type: datos.tipo,
          categoryId: categoria.id,
          categoryName: categoria.name,
          amount: monto,
          description: datos.descripcion,
          paymentMethod: datos.paymentMethod,
          referenceType: "MANUAL",
          date: new Date(`${datos.fecha}T12:00:00.000Z`),
          userId: user.id,
        },
      });

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "CAJA_MOVIMIENTO_REGISTRADO",
        entity: "CashMovement",
        entityId: creado.id,
        metadata: {
          tipo: datos.tipo,
          categoria: categoria.name,
          monto: monto.toString(),
        },
      });

      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarCaja();
    return { ok: true };
  } catch (e) {
    console.error("[caja] createMovimientoCaja", e);
    return { ok: false, error: "No se pudo registrar el movimiento. Intentá de nuevo." };
  }
}

// ---------- Categorías configurables ----------

export async function createCategoria(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = createCategoriaSchema.safeParse({
    name: texto(formData, "name"),
    tipo: texto(formData, "tipo"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);

  try {
    await prisma.$transaction(async (tx) => {
      await asegurarSemillasEnTx(tx, bazar.id);
      const creada = await tx.cashCategory.create({
        data: { bazarId: bazar.id, name: parsed.data.name, type: parsed.data.tipo },
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "CAJA_CATEGORIA_CREADA",
        entity: "CashCategory",
        entityId: creada.id,
        metadata: { name: creada.name, tipo: creada.type },
      });
    });

    revalidarCaja();
    return { ok: true };
  } catch (e) {
    if (esErrorUnico(e)) {
      return {
        ok: false,
        error: "Ya existe una categoría con ese nombre para este tipo en el bazar.",
        fieldErrors: { name: ["Nombre duplicado"] },
      };
    }
    console.error("[caja] createCategoria", e);
    return { ok: false, error: "No se pudo crear la categoría. Intentá de nuevo." };
  }
}

export async function setCategoriaActiva(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const categoriaId = texto(formData, "categoriaId");
  const activo = texto(formData, "activo") === "true";
  if (!categoriaId) return { ok: false, error: "Datos inválidos." };

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.cashCategory.findFirst({
        where: { id: categoriaId, bazarId: bazar.id },
      });
      if (!existente) return { error: "La categoría no existe en este bazar." };

      await tx.cashCategory.update({
        where: { id: existente.id },
        data: { isActive: activo },
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: activo ? "CAJA_CATEGORIA_ACTIVADA" : "CAJA_CATEGORIA_DESACTIVADA",
        entity: "CashCategory",
        entityId: existente.id,
        metadata: { name: existente.name },
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarCaja();
    return { ok: true };
  } catch (e) {
    console.error("[caja] setCategoriaActiva", e);
    return { ok: false, error: "No se pudo actualizar la categoría. Intentá de nuevo." };
  }
}

// ---------- Cierre de caja diario ----------

export async function cerrarCaja(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para cerrar la caja." };
  const { bazar, user } = ctx;

  const parsed = cerrarCajaSchema.safeParse({
    fecha: texto(formData, "fecha"),
    montoContado: texto(formData, "montoContado"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const { fecha } = parsed.data;
  const contado = new Decimal(parsed.data.montoContado);

  const rango = rangoDiaEnZona(fecha, bazar.timezone);
  const fechaDb = new Date(`${fecha}T12:00:00.000Z`);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.cashClosing.findFirst({
        where: { bazarId: bazar.id, date: fechaDb },
      });
      if (existente) return { error: `El ${fecha} ya tiene cierre registrado.` };

      // Saldo inicial: lo contado del cierre anterior o el acumulado previo.
      const cierreAnterior = await tx.cashClosing.findFirst({
        where: { bazarId: bazar.id, date: { lt: fechaDb } },
        orderBy: { date: "desc" },
      });

      let saldoInicial: Decimal;
      if (cierreAnterior) {
        saldoInicial = cierreAnterior.countedCash ?? cierreAnterior.expectedCash;
      } else {
        const previos = await tx.cashMovement.findMany({
          where: {
            bazarId: bazar.id,
            paymentMethod: "EFECTIVO",
            date: { lt: rango.desde },
          },
          select: { type: true, amount: true, paymentMethod: true },
        });
        saldoInicial = saldoEfectivoAcumulado(previos);
      }

      const delDia = await tx.cashMovement.findMany({
        where: {
          bazarId: bazar.id,
          paymentMethod: "EFECTIVO",
          date: { gte: rango.desde, lt: rango.hasta },
        },
        select: { type: true, amount: true, referenceType: true },
      });

      const resumen = resumirMovimientosDia(delDia, saldoInicial);
      const diferencia = contado.minus(resumen.efectivoEsperado);

      const bancoMovs = await tx.bankTransaction.findMany({
        where: { bazarId: bazar.id, date: { lt: rango.hasta } },
        select: { type: true, amount: true },
      });
      const bancoSnapshot = saldoBanco(bancoMovs);

      const creado = await tx.cashClosing.create({
        data: {
          bazarId: bazar.id,
          date: fechaDb,
          openingBalance: saldoInicial,
          cashSalesTotal: resumen.ventasEfectivoNeto,
          otherIncome: resumen.otrosIngresos,
          expenses: resumen.gastos,
          expectedCash: resumen.efectivoEsperado,
          countedCash: contado,
          difference: diferencia,
          bankBalanceSnapshot: bancoSnapshot,
          closedById: user.id,
        },
      });

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "CAJA_CERRADA",
        entity: "CashClosing",
        entityId: creado.id,
        metadata: {
          fecha,
          esperado: resumen.efectivoEsperado.toString(),
          contado: contado.toString(),
          diferencia: diferencia.toString(),
        },
      });

      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarCaja();
    return { ok: true };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, error: `El ${fecha} ya tiene cierre registrado.` };
    }
    console.error("[caja] cerrarCaja", e);
    return { ok: false, error: "No se pudo cerrar la caja. Intentá de nuevo." };
  }
}
