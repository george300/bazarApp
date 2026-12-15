"use server";

import { revalidatePath } from "next/cache";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { requireBazarRole } from "@/lib/tenant";
import { createBancoMovimientoSchema } from "@/lib/validations/caja";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Banco del barrio (libreta informal): depósitos y retiros por bazar.
 * Solo ADMIN_BAZAR registra; el saldo se calcula de los movimientos.
 * No genera movimiento de caja automático: si el dinero salió físicamente
 * de la caja, se registra el egreso en Caja (categoría "Depósito al banco").
 * Los movimientos no se editan ni borran: un error se corrige con el
 * movimiento contrario.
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

export async function createBancoMovimiento(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = createBancoMovimientoSchema.safeParse({
    tipo: texto(formData, "tipo"),
    monto: texto(formData, "monto"),
    fecha: texto(formData, "fecha"),
    concepto: texto(formData, "concepto"),
    referencia: texto(formData, "referencia"),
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
    await prisma.$transaction(async (tx) => {
      const creado = await tx.bankTransaction.create({
        data: {
          bazarId: bazar.id,
          type: datos.tipo,
          amount: monto,
          date: new Date(`${datos.fecha}T12:00:00.000Z`),
          concept: datos.concepto || null,
          reference: datos.referencia || null,
          userId: user.id,
        },
      });

      await tx.auditLog.create({
        data: {
          bazarId: bazar.id,
          userId: user.id,
          action: datos.tipo === "DEPOSITO" ? "BANCO_DEPOSITO" : "BANCO_RETIRO",
          entity: "BankTransaction",
          entityId: creado.id,
          metadata: { monto: monto.toString(), fecha: datos.fecha },
        },
      });
    });

    revalidatePath("/app");
    revalidatePath("/app/banco");
    revalidatePath("/app/caja");
    return { ok: true };
  } catch (e) {
    console.error("[banco] createBancoMovimiento", e);
    return { ok: false, error: "No se pudo registrar el movimiento. Intentá de nuevo." };
  }
}
