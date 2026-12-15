"use server";

import { revalidatePath } from "next/cache";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin } from "@/lib/tenant";
import { aFechaISO, aplicarAbonoDias } from "@/lib/suscripciones";
import { fechaHoyEnZona } from "@/lib/caja";
import { registrarAbonoSchema } from "@/lib/validations/suscripciones";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Abonos de suscripción (solo SUPERADMIN): cada abono compra días de acceso
 * (15, 30 o los que se carguen) y mueve la caducidad del bazar
 * (subscriptionPaidThrough). Sin cobertura ni prueba vigente,
 * getCurrentBazar bloquea el acceso del bazar.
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

function revalidarSuscripcion(bazarId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/bazares");
  revalidatePath("/admin/suscripciones");
  if (bazarId) revalidatePath(`/admin/bazares/${bazarId}`);
}

export async function registrarAbono(
  bazarId: string,
  formData: FormData,
): Promise<ActionResult<{ diasCubiertos: number; paidThroughISO: string | null }>> {
  const ctx = await getPlatformAdmin().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { user: admin } = ctx;

  const parsed = registrarAbonoSchema.safeParse({
    monto: texto(formData, "monto"),
    dias: texto(formData, "dias"),
    metodo: texto(formData, "metodo"),
    fecha: texto(formData, "fecha"),
    referencia: texto(formData, "referencia"),
    notas: texto(formData, "notas"),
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
  const dias = Number(datos.dias);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const bazar = await tx.bazar.findUnique({ where: { id: bazarId } });
      if (!bazar) return { error: "El bazar no existe.", dias: 0, paidThroughISO: null };

      const aplicacion = aplicarAbonoDias({
        paidThroughISO: aFechaISO(bazar.subscriptionPaidThrough),
        fechaPagoISO: datos.fecha,
        dias,
      });

      const pago = await tx.subscriptionPayment.create({
        data: {
          bazarId: bazar.id,
          amount: monto,
          currency: bazar.subscriptionCurrency,
          paidAt: new Date(`${datos.fecha}T12:00:00.000Z`),
          method: datos.metodo,
          reference: datos.referencia || null,
          notes: datos.notas || null,
          daysCovered: aplicacion.diasCubiertos,
          balanceAfter: bazar.subscriptionBalance,
          paidThroughAfter: aplicacion.paidThroughISO
            ? new Date(`${aplicacion.paidThroughISO}T12:00:00.000Z`)
            : null,
          registeredById: admin.id,
        },
      });

      const hoy = fechaHoyEnZona(bazar.timezone);
      const activa =
        (aplicacion.paidThroughISO !== null && aplicacion.paidThroughISO >= hoy) ||
        (bazar.trialEndsAt !== null && bazar.trialEndsAt.getTime() > Date.now());

      await tx.bazar.update({
        where: { id: bazar.id },
        data: {
          subscriptionPaidThrough: aplicacion.paidThroughISO
            ? new Date(`${aplicacion.paidThroughISO}T12:00:00.000Z`)
            : null,
          subscriptionStatus: activa ? "ACTIVO" : "VENCIDO",
        },
      });

      await tx.auditLog.create({
        data: {
          bazarId: bazar.id,
          userId: admin.id,
          action: "SUSCRIPCION_ABONO",
          entity: "SubscriptionPayment",
          entityId: pago.id,
          metadata: {
            monto: monto.toString(),
            moneda: bazar.subscriptionCurrency,
            diasCubiertos: String(aplicacion.diasCubiertos),
            cubiertoHasta: aplicacion.paidThroughISO ?? "",
          },
        },
      });

      return {
        error: null,
        dias: aplicacion.diasCubiertos,
        paidThroughISO: aplicacion.paidThroughISO,
      };
    });

    if (resultado.error) return { ok: false, error: resultado.error };

    revalidarSuscripcion(bazarId);
    return {
      ok: true,
      data: {
        diasCubiertos: resultado.dias,
        paidThroughISO: resultado.paidThroughISO,
      },
    };
  } catch (e) {
    console.error("[suscripciones] registrarAbono", e);
    return { ok: false, error: "No se pudo registrar el abono. Intentá de nuevo." };
  }
}
