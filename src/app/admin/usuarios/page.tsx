import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatearFecha } from "@/lib/format";

const POR_PAGINA = 20;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const ETIQUETA_ROL: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  ADMIN_BAZAR: "Admin. de bazar",
  EMPLEADO: "Empleado",
};

// Lista global de usuarios de la plataforma (SUPERADMIN), con filtros.
export default async function UsuariosAdminPage({
  searchParams,
}: {
  searchParams: { q?: string; rol?: string; bazarId?: string; estado?: string; pagina?: string };
}) {
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const q = searchParams.q?.trim() ?? "";
  const rol =
    searchParams.rol === "SUPERADMIN" ||
    searchParams.rol === "ADMIN_BAZAR" ||
    searchParams.rol === "EMPLEADO"
      ? searchParams.rol
      : undefined;
  const bazarId = searchParams.bazarId || undefined;
  const estado = searchParams.estado; // "ACTIVO" | "INACTIVO"

  const where: Prisma.UserWhereInput = {
    ...(rol ? { role: rol } : {}),
    ...(bazarId === "sin-bazar" ? { bazarId: null } : bazarId ? { bazarId } : {}),
    ...(estado === "ACTIVO" ? { isActive: true } : estado === "INACTIVO" ? { isActive: false } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, usuarios, bazares] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: [{ role: "asc" }, { name: "asc" }],
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: { bazar: { select: { id: true, name: true, slug: true } } },
    }),
    prisma.bazar.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    }),
  ]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (rol) params.set("rol", rol);
    if (bazarId) params.set("bazarId", bazarId);
    if (estado) params.set("estado", estado);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/admin/usuarios${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Usuarios</h1>
          <p className="text-sm text-muted-foreground">
            {total} usuario{total === 1 ? "" : "s"} en la plataforma
          </p>
        </div>
        <Link
          href="/admin/usuarios/nuevo"
          className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Nuevo usuario
        </Link>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre o email…"
          className={`${claseInput} min-w-52 flex-1 sm:max-w-xs`}
        />
        <select name="rol" defaultValue={rol ?? ""} className={claseInput}>
          <option value="">Todos los roles</option>
          <option value="SUPERADMIN">Superadmin</option>
          <option value="ADMIN_BAZAR">Admin. de bazar</option>
          <option value="EMPLEADO">Empleado</option>
        </select>
        <select name="bazarId" defaultValue={bazarId ?? ""} className={claseInput}>
          <option value="">Todos los bazares</option>
          <option value="sin-bazar">Sin bazar (plataforma)</option>
          {bazares.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select name="estado" defaultValue={estado ?? ""} className={claseInput}>
          <option value="">Todos</option>
          <option value="ACTIVO">Activos</option>
          <option value="INACTIVO">Inactivos</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Buscar
        </button>
      </form>

      {usuarios.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin usuarios para este filtro.
        </p>
      ) : (
        <>
          {/* Desktop: tabla */}
          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Usuario</th>
                  <th className="px-3 py-2 font-medium">Rol</th>
                  <th className="px-3 py-2 font-medium">Bazar</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                  <th className="px-3 py-2 font-medium">Último ingreso</th>
                  <th className="px-3 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id} className="border-t">
                    <td className="px-3 py-2">
                      <Link href={`/admin/usuarios/${u.id}`} className="font-medium underline-offset-4 hover:underline">
                        {u.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{u.email}</span>
                    </td>
                    <td className="px-3 py-2">{ETIQUETA_ROL[u.role]}</td>
                    <td className="px-3 py-2">
                      {u.bazar ? (
                        <Link href={`/admin/bazares/${u.bazar.id}`} className="underline-offset-4 hover:underline">
                          {u.bazar.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          u.isActive
                            ? "rounded-full bg-green-600/10 px-2 py-0.5 text-xs font-medium text-green-700"
                            : "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
                        }
                      >
                        {u.isActive ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {u.lastLoginAt ? formatearFecha(u.lastLoginAt, "America/Argentina/Buenos_Aires", true) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Link href={`/admin/usuarios/${u.id}`} className="font-medium underline underline-offset-4">
                        Ver
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Móvil: tarjetas */}
          <ul className="flex flex-col gap-2 md:hidden">
            {usuarios.map((u) => (
              <li key={u.id}>
                <Link href={`/admin/usuarios/${u.id}`} className="block rounded-lg border p-3">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{u.name}</span>
                    <span
                      className={
                        u.isActive
                          ? "rounded-full bg-green-600/10 px-2 py-0.5 text-xs font-medium text-green-700"
                          : "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
                      }
                    >
                      {u.isActive ? "Activo" : "Inactivo"}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {u.email} · {ETIQUETA_ROL[u.role]}
                    {u.bazar ? ` · ${u.bazar.name}` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {totalPaginas > 1 && (
        <nav className="flex items-center gap-3 text-sm">
          {pagina > 1 && (
            <Link href={urlPagina(pagina - 1)} className="underline underline-offset-4">
              ← Anterior
            </Link>
          )}
          <span className="text-muted-foreground">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas && (
            <Link href={urlPagina(pagina + 1)} className="underline underline-offset-4">
              Siguiente →
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
