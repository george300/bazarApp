"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireBazarRole } from "@/lib/tenant";
import {
  archivoDesdeFormulario,
  borrarImagen,
  guardarImagen,
  validarImagen,
} from "@/server/uploads";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Logo del bazar desde el perfil del tenant (solo ADMIN_BAZAR).
 * El bazarId sale siempre de la sesión; el archivo va a public/uploads/bazares.
 */

export async function updateLogoBazar(
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const archivo = archivoDesdeFormulario(formData, "logo");
  if (!archivo) {
    return {
      ok: false,
      error: "Elegí una imagen primero.",
      fieldErrors: { logo: ["Falta el archivo"] },
    };
  }
  const problema = validarImagen(archivo);
  if (problema) {
    return { ok: false, error: problema, fieldErrors: { logo: [problema] } };
  }

  const logoAnterior = bazar.logoUrl;
  const logoUrl = await guardarImagen(archivo, ["bazares"]);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.bazar.update({
        where: { id: bazar.id },
        data: { logoUrl },
      });
      await tx.auditLog.create({
        data: {
          bazarId: bazar.id,
          userId: user.id,
          action: "BAZAR_LOGO_ACTUALIZADO",
          entity: "Bazar",
          entityId: bazar.id,
        },
      });
    });

    await borrarImagen(logoAnterior);
    revalidatePath("/app");
    revalidatePath("/app/perfil");
    revalidatePath("/admin/bazares");
    return { ok: true };
  } catch (e) {
    await borrarImagen(logoUrl);
    console.error("[perfil] updateLogoBazar", e);
    return { ok: false, error: "No se pudo guardar el logo. Intentá de nuevo." };
  }
}

export async function deleteLogoBazar(): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  if (!bazar.logoUrl) {
    return { ok: false, error: "Este bazar no tiene logo cargado." };
  }
  const logoAnterior = bazar.logoUrl;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.bazar.update({
        where: { id: bazar.id },
        data: { logoUrl: null },
      });
      await tx.auditLog.create({
        data: {
          bazarId: bazar.id,
          userId: user.id,
          action: "BAZAR_LOGO_ELIMINADO",
          entity: "Bazar",
          entityId: bazar.id,
        },
      });
    });

    await borrarImagen(logoAnterior);
    revalidatePath("/app");
    revalidatePath("/app/perfil");
    revalidatePath("/admin/bazares");
    return { ok: true };
  } catch (e) {
    console.error("[perfil] deleteLogoBazar", e);
    return { ok: false, error: "No se pudo eliminar el logo. Intentá de nuevo." };
  }
}
