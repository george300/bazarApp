import Link from "next/link";
import type { PurchaseStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { conBazarId } from "@/lib/authz";
import { formatearFecha, formatearMoneda } from "@/lib/format";

const POR_PAGINA = 20;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// Historial de compras DEL bazar de la sesión (siempre conBazarId).
export default async function ComprasPage({
  searchParams,
}: {
  searchParams: { q?: string; estado?: string; pagina?: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const q = searchParams.q?.trim() ?? "";
  const estado: PurchaseStatus | undefined =
    searchParams.estado === "REGISTRADA" || searchParams.estado === "ANULADA"
      ? (searchParams.estado as PurchaseStatus)
      : undefined;

  const where = conBazarId(bazar.id, {
    ...(estado ? { status: estado } : {}),
    ...(q ? { supplierName: { contains: q, mode: "insensitive" as const } } : {}),
  });

  const [total, compras] = await Promise.all([
    prisma.purchase.count({ where }),
    prisma.purchase.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: {
        _count: { select: { items: true } },
        createdBy: { select: { name: true } },
      },
    }),
  ]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (estado) params.set("estado", estado);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/app/compras${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Compras</h1>
          <p className="text-sm text-muted-foreground">
            {bazar.name} · {total} compra{total === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/app/proveedores" className="text-sm font-medium underline underline-offset-4">
            Proveedores
          </Link>
          {esAdmin && (
            <Link
              href="/app/compras/nueva"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Nueva compra
            </Link>
          )}
        </div>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por proveedor…"
          className={`${claseInput} min-w-52 flex-1`}
        />
        <select name="estado" defaultValue={estado ?? ""} className={claseInput}>
          <option value="">Todos los estados</option>
          <option value="REGISTRADA">Registradas</option>
          <option value="ANULADA">Anuladas</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Buscar
        </button>
      </form>

      {compras.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin compras para este filtro.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {compras.map((c) => (
            <li key={c.id}>
              <Link
                href={`/app/compras/${c.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-accent/50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {c.supplierName}
                    {c.status === "ANULADA" && (
                      <span className="ml-2 text-xs font-normal text-destructive">(anulada)</span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatearFecha(c.date, bazar.timezone)} · {c._count.items} ítem
                    {c._count.items === 1 ? "" : "s"} · por {c.createdBy.name}
                  </span>
                </span>
                <span className={`font-semibold ${c.status === "ANULADA" ? "text-muted-foreground line-through" : ""}`}>
                  {formatearMoneda(c.total, bazar.currency)}
                </span>
              </Link>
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
