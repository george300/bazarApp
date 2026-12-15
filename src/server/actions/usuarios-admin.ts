"use server";

import { revalidatePath } from "next/cache";
import { Prisma, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin } from "@/lib/tenant";
import {
  createUsuarioPlataformaSchema,
  resetPasswordSchema,
  usuarioPlataformaSchema,
} from "@/lib/validations/suscripciones";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * CRUD de usuarios desde la plataforma (solo SUPERADMIN).
 * Reglas: SUPERADMIN sin bazar; ADMIN_BAZAR/EMPLEADO siempre con bazar.
 * Un bazar nunca puede quedar sin su único ADMIN_BAZAR activo,
 * y nadie cambia su propio rol/bazar ni se desactiva a sí mismo.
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

function revalidarUsuarios(usuarioId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/usuarios");
  revalidatePath("/admin/bazares");
  if (usuarioId) revalidatePath(`/admin/usuarios/${usuarioId}`);
}

type Tx = Prisma.TransactionClient;

async function auditar(
  tx: Tx,
  datos: {
    bazarId: string | null;
    userId: string;
    action: string;
    entity: string;
    entityId?: string;
    metadata?: Record<string, string>;
  },
) {
  await tx.auditLog.create({ data: datos });
}

function resolverRolYBazar(datos: {
  role: Role;
  bazarId?: string;
}): { bazarId: string | null } | { error: ActionResult } {
  if (datos.role === "SUPERADMIN") {
    return { bazarId: null };
  }
  if (!datos.bazarId) {
    return {
      error: {
        ok: false,
        error: "Elegí el bazar de este usuario.",
        fieldErrors: { bazarId: ["El bazar es obligatorio para este rol"] },
      },
    };
  }
  return { bazarId: datos.bazarId };
}

async function asegurarUltimoAdminSiCorresponde(
  tx: Tx,
  usuario: { id: string; role: Role; bazarId: string | null; isActive: boolean },
  nuevoRol: Role,
  nuevoBazarId: string | null,
  quedaraActivo: boolean,
): Promise<string | null> {
  const dejaDeSerAdminActivo =
    usuario.role === "ADMIN_BAZAR" &&
    usuario.bazarId !== null &&
    usuario.isActive &&
    !(nuevoRol === "ADMIN_BAZAR" && nuevoBazarId === usuario.bazarId && quedaraActivo);
  if (!dejaDeSerAdminActivo) return null;

  const adminsActivos = await tx.user.count({
    where: { bazarId: usuario.bazarId, role: "ADMIN_BAZAR", isActive: true },
  });
  if (adminsActivos <= 1) {
    return "Es el único ADMIN_BAZAR activo de su bazar: no puede quedar sin encargado.";
  }
  return null;
}

// ---------- Alta ----------

export async function createUsuarioPlataforma(
  formData: FormData,
): Promise<ActionResult<{ usuarioId: string }>> {
  const ctx = await getPlatformAdmin().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { user: admin } = ctx;

  const parsed = createUsuarioPlataformaSchema.safeParse({
    name: texto(formData, "name"),
    email: texto(formData, "email"),
    role: texto(formData, "role"),
    bazarId: texto(formData, "bazarId"),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const resuelto = resolverRolYBazar(datos);
  if ("error" in resuelto) return resuelto.error;

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      if (resuelto.bazarId) {
        const bazar = await tx.bazar.findUnique({
          where: { id: resuelto.bazarId },
          select: { id: true },
        });
        if (!bazar) return { error: "El bazar elegido no existe." };
      }

      const passwordHash = await bcrypt.hash(datos.password, 12);
      const creado = await tx.user.create({
        data: {
          name: datos.name,
          email: datos.email,
          passwordHash,
          role: datos.role,
          bazarId: resuelto.bazarId,
        },
      });

      await auditar(tx, {
        bazarId: resuelto.bazarId,
        userId: admin.id,
        action: "USUARIO_CREADO_PLATAFORMA",
        entity: "User",
        entityId: creado.id,
        metadata: { email: creado.email, role: creado.role },
      });

      return { error: null, usuario: creado };
    });

    if (resultado.error || !resultado.usuario) {
      return { ok: false, error: resultado.error ?? "No se pudo crear el usuario." };
    }

    revalidarUsuarios(resultado.usuario.id);
    return { ok: true, data: { usuarioId: resultado.usuario.id } };
  } catch (e) {
    if (esErrorUnico(e)) {
      return {
        ok: false,
        error: "Ya hay un usuario con ese email en la plataforma.",
        fieldErrors: { email: ["Email duplicado"] },
      };
    }
    console.error("[usuarios-admin] createUsuarioPlataforma", e);
    return { ok: false, error: "No se pudo crear el usuario. Intentá de nuevo." };
  }
}

// ---------- Edición (nombre, email, rol, bazar) ----------

export async function updateUsuarioPlataforma(
  usuarioId: string,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await getPlatformAdmin().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { user: admin } = ctx;

  if (usuarioId === admin.id) {
    const cambioProhibido = texto(formData, "role") !== "SUPERADMIN";
    if (cambioProhibido) {
      return { ok: false, error: "No podés cambiar tu propio rol." };
    }
  }

  const parsed = usuarioPlataformaSchema.safeParse({
    name: texto(formData, "name"),
    email: texto(formData, "email"),
    role: texto(formData, "role"),
    bazarId: texto(formData, "bazarId"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const resuelto = resolverRolYBazar(datos);
  if ("error" in resuelto) return resuelto.error;

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.user.findUnique({ where: { id: usuarioId } });
      if (!existente) return { error: "El usuario no existe." };

      if (resuelto.bazarId) {
        const bazar = await tx.bazar.findUnique({
          where: { id: resuelto.bazarId },
          select: { id: true },
        });
        if (!bazar) return { error: "El bazar elegido no existe." };
      }

      const guardia = await asegurarUltimoAdminSiCorresponde(
        tx,
        existente,
        datos.role,
        resuelto.bazarId,
        existente.isActive,
      );
      if (guardia) return { error: guardia };

      await tx.user.update({
        where: { id: existente.id },
        data: {
          name: datos.name,
          email: datos.email,
          role: datos.role,
          bazarId: resuelto.bazarId,
        },
      });

      await auditar(tx, {
        bazarId: resuelto.bazarId,
        userId: admin.id,
        action: "USUARIO_ACTUALIZADO_PLATAFORMA",
        entity: "User",
        entityId: existente.id,
        metadata: { email: datos.email, role: datos.role },
      });

      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarUsuarios(usuarioId);
    return { ok: true };
  } catch (e) {
    if (esErrorUnico(e)) {
      return {
        ok: false,
        error: "Ya hay otro usuario con ese email en la plataforma.",
        fieldErrors: { email: ["Email duplicado"] },
      };
    }
    console.error("[usuarios-admin] updateUsuarioPlataforma", e);
    return { ok: false, error: "No se pudo guardar el usuario. Intentá de nuevo." };
  }
}

// ---------- Activar / desactivar ----------

export async function setUsuarioActivoPlataforma(
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await getPlatformAdmin().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { user: admin } = ctx;

  const usuarioId = texto(formData, "userId");
  const activo = texto(formData, "activo") === "true";
  if (!usuarioId) return { ok: false, error: "Datos inválidos." };
  if (usuarioId === admin.id && !activo) {
    return { ok: false, error: "No podés desactivar tu propio usuario." };
  }

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.user.findUnique({ where: { id: usuarioId } });
      if (!existente) return { error: "El usuario no existe." };

      const guardia = await asegurarUltimoAdminSiCorresponde(
        tx,
        existente,
        existente.role,
        existente.bazarId,
        activo,
      );
      if (guardia) return { error: guardia };

      await tx.user.update({
        where: { id: existente.id },
        data: { isActive: activo },
      });
      await auditar(tx, {
        bazarId: existente.bazarId,
        userId: admin.id,
        action: activo ? "USUARIO_ACTIVADO" : "USUARIO_DESACTIVADO",
        entity: "User",
        entityId: existente.id,
        metadata: { email: existente.email },
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarUsuarios(usuarioId);
    return { ok: true };
  } catch (e) {
    console.error("[usuarios-admin] setUsuarioActivoPlataforma", e);
    return { ok: false, error: "No se pudo actualizar el usuario. Intentá de nuevo." };
  }
}

// ---------- Reset de contraseña ----------

export async function resetPasswordUsuario(
  usuarioId: string,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await getPlatformAdmin().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { user: admin } = ctx;

  const parsed = resetPasswordSchema.safeParse({
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.user.findUnique({ where: { id: usuarioId } });
      if (!existente) return { error: "El usuario no existe." };

      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      await tx.user.update({
        where: { id: existente.id },
        data: { passwordHash },
      });
      await auditar(tx, {
        bazarId: existente.bazarId,
        userId: admin.id,
        action: "USUARIO_PASSWORD_RESETEADO",
        entity: "User",
        entityId: existente.id,
        metadata: { email: existente.email },
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarUsuarios(usuarioId);
    return { ok: true };
  } catch (e) {
    console.error("[usuarios-admin] resetPasswordUsuario", e);
    return { ok: false, error: "No se pudo cambiar la contraseña. Intentá de nuevo." };
  }
}
