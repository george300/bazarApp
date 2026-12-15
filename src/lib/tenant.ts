import type { Bazar, Role, User } from "@prisma/client";
import { auth } from "./auth";
import { prisma } from "./prisma";
import { fechaHoyEnZona } from "./caja";
import { tieneAccesoPorSuscripcion } from "./suscripciones";

/**
 * ============ AISLAMIENTO MULTI-TENANT ============
 * Estas funciones son la ÚNICA puerta de entrada a los datos de un bazar.
 *
 * Reglas para toda Server Action / query de negocio:
 * 1. NUNCA aceptar bazarId del cliente (form, URL, body). Sale de la sesión.
 * 2. Toda query lleva `where: { bazarId }` (ver conBazarId en authz.ts).
 * 3. Para leer/editar por id: findFirst({ where: { id, bazarId } }).
 *    Si el registro es de otro bazar devuelve null ("no encontrado"),
 *    sin filtrar que existe en otro tenant.
 * 4. El rol se exige en la action con requireBazarRole, no solo en la UI.
 */

export class NoAutenticadoError extends Error {
  constructor(mensaje = "No hay una sesión activa.") {
    super(mensaje);
    this.name = "NoAutenticadoError";
  }
}

export class SinBazarError extends Error {
  constructor(mensaje = "El usuario no pertenece a ningún bazar.") {
    super(mensaje);
    this.name = "SinBazarError";
  }
}

export class BazarSuspendidoError extends Error {
  constructor(mensaje = "Este bazar está suspendido.") {
    super(mensaje);
    this.name = "BazarSuspendidoError";
  }
}

export class SuscripcionVencidaError extends Error {
  constructor(mensaje = "La suscripción de este bazar está vencida.") {
    super(mensaje);
    this.name = "SuscripcionVencidaError";
  }
}

export class SinPermisoError extends Error {
  constructor(mensaje = "No tenés permiso para esta acción.") {
    super(mensaje);
    this.name = "SinPermisoError";
  }
}

/** Usuario de la sesión (sin tocar la DB). Lanza si no hay sesión. */
export async function getCurrentUser() {
  const session = await auth();
  if (!session?.user?.id) throw new NoAutenticadoError();
  return session.user;
}

/**
 * Bazar del usuario autenticado, verificado contra la DB:
 * - el usuario debe existir, estar activo y pertenecer a ese bazar;
 * - el bazar debe existir y estar ACTIVO (si está suspendido, nadie opera).
 * El SUPERADMIN no tiene bazar: para él esto lanza SinBazarError
 * (usa getPlatformAdmin).
 */
export async function getCurrentBazar(): Promise<{ bazar: Bazar; user: User }> {
  const sesion = await getCurrentUser();

  if (!sesion.bazarId || sesion.role === "SUPERADMIN") {
    throw new SinBazarError();
  }

  const user = await prisma.user.findUnique({ where: { id: sesion.id } });
  if (!user || !user.isActive || user.bazarId !== sesion.bazarId) {
    throw new SinBazarError("La sesión no coincide con un usuario de bazar activo.");
  }

  const bazar = await prisma.bazar.findUnique({ where: { id: sesion.bazarId } });
  if (!bazar) throw new SinBazarError("El bazar de la sesión no existe.");
  if (bazar.status !== "ACTIVO") throw new BazarSuspendidoError();

  // Suscripción/abonos al día (o en período de prueba): si no, no opera.
  const hoy = fechaHoyEnZona(bazar.timezone);
  if (!tieneAccesoPorSuscripcion(bazar, hoy)) {
    throw new SuscripcionVencidaError();
  }

  return { bazar, user };
}

/** Atajo: solo el bazarId de la sesión, para usar en cada `where`. */
export async function getCurrentBazarId(): Promise<string> {
  const { bazar } = await getCurrentBazar();
  return bazar.id;
}

/**
 * Igual que getCurrentBazar, pero además exige uno de los roles dados.
 * Se llama al inicio de CADA Server Action sensible (anular venta, ajustes,
 * cierre de caja, usuarios...), nunca fiarse de que la UI ocultó el botón.
 */
export async function requireBazarRole(
  roles: Role[],
): Promise<{ bazar: Bazar; user: User }> {
  const resultado = await getCurrentBazar();
  if (!roles.includes(resultado.user.role)) {
    throw new SinPermisoError(
      `Requiere rol ${roles.join(" o ")} (tu rol: ${resultado.user.role}).`,
    );
  }
  return resultado;
}

/**
 * Puerta del panel de plataforma (/admin): solo SUPERADMIN, verificado contra DB.
 * Única vía para gestionar bazares. El SUPERADMIN NO entra a datos de negocio
 * de un bazar desde acá (eso será el modo soporte auditado, fase posterior).
 */
export async function getPlatformAdmin(): Promise<{ user: User }> {
  const sesion = await getCurrentUser();
  if (sesion.role !== "SUPERADMIN") throw new SinPermisoError();

  const user = await prisma.user.findUnique({ where: { id: sesion.id } });
  if (!user || !user.isActive || user.role !== "SUPERADMIN" || user.bazarId !== null) {
    throw new SinPermisoError("Sesión de plataforma inválida.");
  }
  return { user };
}
