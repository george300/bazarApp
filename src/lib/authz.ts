import type { AppRole } from "@/types/next-auth";

// Usuario mínimo que el guard de rutas necesita (sale del JWT).
export interface UsuarioSesionMinimo {
  role: AppRole;
  bazarId: string | null;
}

/**
 * Lógica pura del guard de rutas (testeable sin Next ni DB).
 * Devuelve la ruta a la que redirigir, o null si el acceso está permitido.
 *
 * Reglas:
 * - Sin sesión → /login.
 * - SUPERADMIN → solo /admin (si pide /app va a /admin).
 * - ADMIN_BAZAR / EMPLEADO → solo /app (si pide /admin va a /app).
 * - Usuario de bazar sin bazarId en el token → /login (token inválido).
 */
export function destinoSiNoAutorizado(
  pathname: string,
  user: UsuarioSesionMinimo | null | undefined,
): string | null {
  const esAdmin = pathname.startsWith("/admin");
  const esApp = pathname.startsWith("/app");

  if (!esAdmin && !esApp) return null;
  if (!user) return "/login";

  if (esAdmin) {
    return user.role === "SUPERADMIN" ? null : "/app";
  }

  // Ruta /app (tenant)
  if (user.role === "SUPERADMIN") return "/admin";
  if (!user.bazarId) return "/login";
  return null;
}

/**
 * Fuerza el bazarId del usuario autenticado sobre cualquier `where`,
 * descartando un bazarId que pudiera venir del cliente.
 * Uso en actions:  await prisma.product.findMany({ where: conBazarId(bazarId, { isActive: true }) })
 */
export function conBazarId<T extends Record<string, unknown>>(
  bazarId: string,
  where: T = {} as T,
): T & { bazarId: string } {
  const { bazarId: _ignorado, ...resto } = where as Record<string, unknown>;
  return { ...resto, bazarId } as T & { bazarId: string };
}
