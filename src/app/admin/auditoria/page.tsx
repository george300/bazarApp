import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatearFecha } from "@/lib/format";

const POR_PAGINA = 30;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// Auditoría global de la plataforma: acciones de SUPERADMIN y de los bazares.
export default async function AuditoriaPage({
  searchParams,
}: {
  searchParams: { q?: string; bazarId?: string; usuarioId?: string; pagina?: string };
}) {
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const q = searchParams.q?.trim() ?? "";
  const bazarId = searchParams.bazarId || undefined;
  const usuarioId = searchParams.usuarioId || undefined;

  const where: Prisma.AuditLogWhereInput = {
    ...(bazarId === "plataforma" ? { bazarId: null } : bazarId ? { bazarId } : {}),
    ...(usuarioId ? { userId: usuarioId } : {}),
    ...(q
      ? {
          OR: [
            { action: { contains: q, mode: "insensitive" as const } },
            { entity: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, logs, bazares, usuarios] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: {
        user: { select: { name: true, email: true } },
        bazar: { select: { name: true } },
      },
    }),
    prisma.bazar.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
  ]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (bazarId) params.set("bazarId", bazarId);
    if (usuarioId) params.set("usuarioId", usuarioId);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/admin/auditoria${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-bold">Auditoría</h1>
        <p className="text-sm text-muted-foreground">
          {total} registro{total === 1 ? "" : "s"} · acciones de plataforma y de los bazares
        </p>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar acción o entidad (ej: VENTA, BAZAR)…"
          className={`${claseInput} min-w-52 flex-1 sm:max-w-xs`}
        />
        <select name="bazarId" defaultValue={bazarId ?? ""} className={claseInput}>
          <option value="">Todos los bazares</option>
          <option value="plataforma">Solo plataforma</option>
          {bazares.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select name="usuarioId" defaultValue={usuarioId ?? ""} className={claseInput}>
          <option value="">Todos los usuarios</option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Filtrar
        </button>
      </form>

      {logs.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin registros para este filtro.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {logs.map((log) => (
            <li key={log.id} className="rounded-lg border px-3 py-2 text-sm">
              <p className="font-medium">{log.action}</p>
              <p className="text-xs text-muted-foreground">
                {log.user ? `${log.user.name} (${log.user.email})` : "sistema"} ·{" "}
                {log.bazar ? log.bazar.name : "plataforma"} ·{" "}
                {formatearFecha(log.createdAt, "UTC", true)}
                {log.entityId ? ` · ${log.entity} ${log.entityId.slice(0, 8)}…` : ""}
              </p>
            </li>
          ))}
        </ul>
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
