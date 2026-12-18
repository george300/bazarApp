"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireBazarRole } from "@/lib/tenant";
import { z } from "zod";
import { borrarImagen } from "@/server/uploads";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Logo del bazar desde el perfil del tenant (solo ADMIN_BAZAR).
 * El bazarId sale siempre de la sesión; la imagen es un LINK externo
 * (no se almacena el archivo en el servidor).
 */

const logoUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url("URL de imagen inválida")
  .refine(
    (v) => v.startsWith("http://") || v.startsWith("https://"),
    "La URL debe empezar con http:// o https://",
  );

export async function updateLogoBazar(
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = logoUrlSchema.safeParse(
    String(formData.get("logoUrl") ?? "").trim(),
  );
  if (!parsed.success) {
    return {
      ok: false,
      error: "Revisá la URL del logo.",
      fieldErrors: { logoUrl: [parsed.error.issues[0]?.message ?? "URL inválida"] },
    };
  }

  const logoAnterior = bazar.logoUrl;
  const logoUrl = parsed.data;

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

    if (logoUrl !== logoAnterior) {
      await borrarImagen(logoAnterior);
    }
    revalidatePath("/app");
    revalidatePath("/app/perfil");
    revalidatePath("/admin/bazares");
    return { ok: true };
  } catch (e) {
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
