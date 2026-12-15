import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { formatearMoneda } from "@/lib/format";

const POR_PAGINA = 20;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// Proveedores DEL bazar de la sesión.
export default async function ProveedoresPage({
  searchParams,
}: {
  searchParams: { q?: string; pagina?: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const q = searchParams.q?.trim() ?? "";

  const where = {
    bazarId: bazar.id,
    isActive: true,
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { phone: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, proveedores] = await Promise.all([
    prisma.supplier.count({ where }),
    prisma.supplier.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: { _count: { select: { purchases: true } } },
    }),
  ]);

  const gastos = proveedores.length
    ? await prisma.purchase.groupBy({
        by: ["supplierId"],
        where: {
          bazarId: bazar.id,
          status: "REGISTRADA",
          supplierId: { in: proveedores.map((p) => p.id) },
        },
        _sum: { total: true },
      })
    : [];
  const gastoPorProveedor = new Map(gastos.map((g) => [g.supplierId, g._sum.total]));

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/app/proveedores${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Proveedores</h1>
          <p className="text-sm text-muted-foreground">
            {bazar.name} · {total} proveedor{total === 1 ? "" : "es"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/app/compras" className="text-sm font-medium underline underline-offset-4">
            Compras
          </Link>
          {esAdmin && (
            <Link
              href="/app/proveedores/nuevo"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Nuevo
            </Link>
          )}
        </div>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre o teléfono…"
          className={`${claseInput} min-w-52 flex-1`}
        />
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Buscar
        </button>
      </form>

      {proveedores.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin proveedores para este filtro.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {proveedores.map((p) => {
            const gasto = gastoPorProveedor.get(p.id);
            return (
              <li key={p.id}>
                <Link
                  href={`/app/proveedores/${p.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-accent/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.phone ?? "sin teléfono"} · {p._count.purchases} compra
                      {p._count.purchases === 1 ? "" : "s"}
                    </span>
                  </span>
                  {gasto && (
                    <span className="font-semibold">{formatearMoneda(gasto, bazar.currency)}</span>
                  )}
                </Link>
              </li>
            );
          })}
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
