"use server";

import { revalidatePath } from "next/cache";
import { Prisma, type BazarStatus } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin } from "@/lib/tenant";
import {
  createBazarSchema,
  createBazarUserSchema,
  updateBazarSchema,
} from "@/lib/validations/bazares";
import {
  archivoDesdeFormulario,
  borrarImagen,
  guardarImagen,
  validarImagen,
} from "@/server/uploads";

/**
 * Acciones de plataforma (SOLO SUPERADMIN vía getPlatformAdmin).
 * No se toca ningún dato de negocio de los bazares: solo el alta/edición
 * del tenant, su estado y sus usuarios ADMIN_BAZAR. Todo muta con AuditLog.
 */

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function opcional(valor: string): string | undefined {
  return valor === "" ? undefined : valor;
}

function errorDeValidacion(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): ActionResult {
  const { fieldErrors } = error.flatten();
  const limpios: Record<string, string[]> = {};
  for (const [campo, mensajes] of Object.entries(fieldErrors)) {
    if (mensajes && mensajes.length > 0) limpios[campo] = mensajes;
  }
  return {
    ok: false,
    error: "Revisá los datos marcados.",
    fieldErrors: limpios,
  };
}

function esErrorUnico(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
  );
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

function revalidarBazar(bazarId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/bazares");
  if (bazarId) revalidatePath(`/admin/bazares/${bazarId}`);
}

// ---------- Logo (helper compartido de imágenes, carpeta uploads/bazares) ----------

function archivoLogo(formData: FormData): File | null {
  return archivoDesdeFormulario(formData, "logo");
}

function validarLogo(archivo: File): string | null {
  const problema = validarImagen(archivo);
  return problema ? problema.replace("La imagen", "El logo") : null;
}

async function guardarLogo(archivo: File): Promise<string> {
  return guardarImagen(archivo, ["bazares"]);
}

async function borrarLogoAnterior(url: string | null | undefined) {
  await borrarImagen(url);
}

// ---------- Alta de bazar + ADMIN_BAZAR inicial ----------

export async function createBazar(
  formData: FormData,
): Promise<ActionResult<{ bazarId: string }>> {
  let admin;
  try {
    ({ user: admin } = await getPlatformAdmin());
  } catch {
    return { ok: false, error: "No tenés permiso para esta acción." };
  }

  const parsed = createBazarSchema.safeParse({
    name: texto(formData, "name"),
    slug: texto(formData, "slug"),
    address: texto(formData, "address"),
    phone: texto(formData, "phone"),
    email: texto(formData, "email"),
    currency: texto(formData, "currency"),
    timezone: texto(formData, "timezone"),
    subscriptionFee: texto(formData, "subscriptionFee"),
    subscriptionCurrency: texto(formData, "subscriptionCurrency"),
    subscriptionPeriodDays: texto(formData, "subscriptionPeriodDays"),
    adminName: texto(formData, "adminName"),
    adminEmail: texto(formData, "adminEmail"),
    adminPassword: String(formData.get("adminPassword") ?? ""),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const logo = archivoLogo(formData);
  if (logo) {
    const problema = validarLogo(logo);
    if (problema) {
      return { ok: false, error: problema, fieldErrors: { logo: [problema] } };
    }
  }

  let logoUrl: string | undefined;
  if (logo) logoUrl = await guardarLogo(logo);

  try {
    const passwordHash = await bcrypt.hash(datos.adminPassword, 12);

    const bazar = await prisma.$transaction(async (tx) => {
      const creado = await tx.bazar.create({
        data: {
          name: datos.name,
          slug: datos.slug,
          address: opcional(datos.address ?? ""),
          phone: opcional(datos.phone ?? ""),
          email: opcional(datos.email ?? ""),
          currency: datos.currency,
          timezone: datos.timezone,
          subscriptionFee: new Decimal(datos.subscriptionFee),
          subscriptionCurrency: datos.subscriptionCurrency,
          subscriptionPeriodDays: Number(datos.subscriptionPeriodDays),
          // Todo bazar nuevo arranca con 30 días de prueba.
          trialEndsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          logoUrl,
        },
      });

      await tx.user.create({
        data: {
          name: datos.adminName,
          email: datos.adminEmail,
          passwordHash,
          role: "ADMIN_BAZAR",
          bazarId: creado.id,
        },
      });

      await auditar(tx, {
        bazarId: creado.id,
        userId: admin.id,
        action: "BAZAR_CREADO",
        entity: "Bazar",
        entityId: creado.id,
        metadata: { slug: creado.slug, adminEmail: datos.adminEmail },
      });

      return creado;
    });

    revalidarBazar(bazar.id);
    return { ok: true, data: { bazarId: bazar.id } };
  } catch (e) {
    await borrarLogoAnterior(logoUrl);
    if (esErrorUnico(e)) {
      return {
        ok: false,
        error: "El slug o el email del encargado ya están en uso.",
      };
    }
    console.error("[bazares] createBazar", e);
    return { ok: false, error: "No se pudo crear el bazar. Intentá de nuevo." };
  }
}

// ---------- Edición de datos del bazar ----------

export async function updateBazar(
  bazarId: string,
  formData: FormData,
): Promise<ActionResult> {
  let admin;
  try {
    ({ user: admin } = await getPlatformAdmin());
  } catch {
    return { ok: false, error: "No tenés permiso para esta acción." };
  }

  const parsed = updateBazarSchema.safeParse({
    name: texto(formData, "name"),
    slug: texto(formData, "slug"),
    address: texto(formData, "address"),
    phone: texto(formData, "phone"),
    email: texto(formData, "email"),
    currency: texto(formData, "currency"),
    timezone: texto(formData, "timezone"),
    subscriptionFee: texto(formData, "subscriptionFee"),
    subscriptionCurrency: texto(formData, "subscriptionCurrency"),
    subscriptionPeriodDays: texto(formData, "subscriptionPeriodDays"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const existente = await prisma.bazar.findUnique({ where: { id: bazarId } });
  if (!existente) return { ok: false, error: "El bazar no existe." };

  const logo = archivoLogo(formData);
  if (logo) {
    const problema = validarLogo(logo);
    if (problema) {
      return { ok: false, error: problema, fieldErrors: { logo: [problema] } };
    }
  }

  let logoUrl: string | undefined;
  if (logo) logoUrl = await guardarLogo(logo);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.bazar.update({
        where: { id: bazarId },
        data: {
          name: datos.name,
          slug: datos.slug,
          address: opcional(datos.address ?? ""),
          phone: opcional(datos.phone ?? ""),
          email: opcional(datos.email ?? ""),
          currency: datos.currency,
          timezone: datos.timezone,
          subscriptionFee: new Decimal(datos.subscriptionFee),
          subscriptionCurrency: datos.subscriptionCurrency,
          subscriptionPeriodDays: Number(datos.subscriptionPeriodDays),
          ...(logoUrl ? { logoUrl } : {}),
        },
      });

      await auditar(tx, {
        bazarId,
        userId: admin.id,
        action: "BAZAR_ACTUALIZADO",
        entity: "Bazar",
        entityId: bazarId,
        metadata: { slug: datos.slug },
      });
    });

    if (logoUrl) await borrarLogoAnterior(existente.logoUrl);
    revalidarBazar(bazarId);
    return { ok: true };
  } catch (e) {
    await borrarLogoAnterior(logoUrl);
    if (esErrorUnico(e)) {
      return { ok: false, error: "El slug ya está en uso por otro bazar." };
    }
    console.error("[bazares] updateBazar", e);
    return { ok: false, error: "No se pudo guardar el bazar. Intentá de nuevo." };
  }
}

// ---------- Suspender / reactivar ----------

export async function setBazarEstado(
  formData: FormData,
): Promise<ActionResult> {
  let admin;
  try {
    ({ user: admin } = await getPlatformAdmin());
  } catch {
    return { ok: false, error: "No tenés permiso para esta acción." };
  }

  const bazarId = texto(formData, "bazarId");
  const estado = texto(formData, "estado") as BazarStatus;
  if (!bazarId || (estado !== "ACTIVO" && estado !== "SUSPENDIDO")) {
    return { ok: false, error: "Datos inválidos." };
  }

  const bazar = await prisma.bazar.findUnique({ where: { id: bazarId } });
  if (!bazar) return { ok: false, error: "El bazar no existe." };
  if (bazar.status === estado) {
    return { ok: false, error: "El bazar ya está en ese estado." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.bazar.update({ where: { id: bazarId }, data: { status: estado } });
      await auditar(tx, {
        bazarId,
        userId: admin.id,
        action: estado === "SUSPENDIDO" ? "BAZAR_SUSPENDIDO" : "BAZAR_REACTIVADO",
        entity: "Bazar",
        entityId: bazarId,
        metadata: { estadoAnterior: bazar.status },
      });
    });

    revalidarBazar(bazarId);
    return { ok: true };
  } catch (e) {
    console.error("[bazares] setBazarEstado", e);
    return { ok: false, error: "No se pudo cambiar el estado. Intentá de nuevo." };
  }
}

// ---------- Usuarios ADMIN_BAZAR de un bazar ----------

export async function createUsuarioBazar(
  bazarId: string,
  formData: FormData,
): Promise<ActionResult> {
  let admin;
  try {
    ({ user: admin } = await getPlatformAdmin());
  } catch {
    return { ok: false, error: "No tenés permiso para esta acción." };
  }

  const parsed = createBazarUserSchema.safeParse({
    name: texto(formData, "name"),
    email: texto(formData, "email"),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);

  const bazar = await prisma.bazar.findUnique({ where: { id: bazarId } });
  if (!bazar) return { ok: false, error: "El bazar no existe." };

  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    await prisma.$transaction(async (tx) => {
      // El rol lo fija el servidor: por ahora solo ADMIN_BAZAR desde plataforma.
      const creado = await tx.user.create({
        data: {
          name: parsed.data.name,
          email: parsed.data.email,
          passwordHash,
          role: "ADMIN_BAZAR",
          bazarId,
        },
      });

      await auditar(tx, {
        bazarId,
        userId: admin.id,
        action: "USUARIO_BAZAR_CREADO",
        entity: "User",
        entityId: creado.id,
        metadata: { email: creado.email, role: creado.role },
      });
    });

    revalidarBazar(bazarId);
    return { ok: true };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, error: "Ese email ya está en uso en la plataforma." };
    }
    console.error("[bazares] createUsuarioBazar", e);
    return { ok: false, error: "No se pudo crear el usuario. Intentá de nuevo." };
  }
}

export async function setUsuarioActivo(
  formData: FormData,
): Promise<ActionResult> {
  let admin;
  try {
    ({ user: admin } = await getPlatformAdmin());
  } catch {
    return { ok: false, error: "No tenés permiso para esta acción." };
  }

  const bazarId = texto(formData, "bazarId");
  const userId = texto(formData, "userId");
  const activo = texto(formData, "activo") === "true";
  if (!bazarId || !userId) return { ok: false, error: "Datos inválidos." };

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const usuario = await tx.user.findUnique({ where: { id: userId } });
      if (!usuario || usuario.bazarId !== bazarId) {
        return { error: "El usuario no pertenece a este bazar." };
      }

      // Un bazar nunca puede quedar sin ningún ADMIN_BAZAR activo.
      if (!activo && usuario.role === "ADMIN_BAZAR") {
        const adminsActivos = await tx.user.count({
          where: { bazarId, role: "ADMIN_BAZAR", isActive: true },
        });
        if (adminsActivos <= 1) {
          return {
            error:
              "Es el único ADMIN_BAZAR activo del bazar: creá otro encargado antes de desactivarlo.",
          };
        }
      }

      await tx.user.update({ where: { id: userId }, data: { isActive: activo } });
      await auditar(tx, {
        bazarId,
        userId: admin.id,
        action: activo ? "USUARIO_ACTIVADO" : "USUARIO_DESACTIVADO",
        entity: "User",
        entityId: userId,
        metadata: { email: usuario.email },
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarBazar(bazarId);
    return { ok: true };
  } catch (e) {
    console.error("[bazares] setUsuarioActivo", e);
    return { ok: false, error: "No se pudo actualizar el usuario. Intentá de nuevo." };
  }
}
