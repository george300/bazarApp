import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { conBazarId } from "@/lib/authz";
import { esStockBajo } from "@/lib/inventario";
import { formatearCantidad, formatearMoneda } from "@/lib/format";
import { EscanearCodigoProductos } from "@/components/layout/barcode-scanner";

const POR_PAGINA = 20;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// Listado de productos DEL bazar de la sesión (siempre conBazarId).
// Búsqueda por nombre, SKU o código de barras. El escaneo con cámara llega en la Fase 7.
export default async function ProductosPage({
  searchParams,
}: {
  searchParams: { q?: string; categoria?: string; inactivos?: string; pagina?: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const q = searchParams.q?.trim() ?? "";
  const categoria = searchParams.categoria?.trim() ?? "";
  const verInactivos = searchParams.inactivos === "1";

  const where = conBazarId(
    bazar.id,
    {
      ...(verInactivos ? {} : { isActive: true }),
      ...(categoria ? { category: categoria } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { sku: { contains: q, mode: "insensitive" as const } },
              { barcode: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    } as Prisma.ProductWhereInput,
  );

  const [total, productos, categorias] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
    }),
    prisma.product.findMany({
      where: { bazarId: bazar.id, isActive: true },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categoria) params.set("categoria", categoria);
    if (verInactivos) params.set("inactivos", "1");
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/app/productos${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Productos</h1>
          <p className="text-sm text-muted-foreground">
            {bazar.name} · {total} producto{total === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/app/compras" className="text-sm font-medium underline underline-offset-4">
            Compras
          </Link>
          <Link
            href="/app/productos/alertas"
            className="text-sm font-medium underline underline-offset-4"
          >
            Stock bajo
          </Link>
          <Link
            href="/app/productos/movimientos"
            className="text-sm font-medium underline underline-offset-4"
          >
            Movimientos
          </Link>
          {esAdmin && (
            <Link
              href="/app/productos/nuevo"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Nuevo
            </Link>
          )}
        </div>
      </div>

      <form method="get" className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder="Buscar por nombre, SKU o código de barras…"
            className={`${claseInput} min-w-52 flex-1`}
          />
          <select name="categoria" defaultValue={categoria} className={claseInput}>
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c.category} value={c.category}>
                {c.category}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
          >
            Buscar
          </button>
          <EscanearCodigoProductos />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" name="inactivos" value="1" defaultChecked={verInactivos} />
          Mostrar también inactivos
        </label>
      </form>

      {productos.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin productos para este filtro
          {esAdmin ? ". Creá el primero con “Nuevo”." : "."}
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {productos.map((p) => {
            const bajo = p.isActive && esStockBajo(p.stock, p.minStock);
            return (
              <li key={p.id}>
                <Link
                  href={`/app/productos/${p.id}`}
                  className="flex items-center gap-3 rounded-lg border p-3 hover:bg-accent/50"
                >
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded bg-muted text-xs text-muted-foreground">
                      sin foto
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {p.name}
                      {!p.isActive && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">(inactivo)</span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.sku} · {p.category}
                      {p.barcode ? ` · ${p.barcode}` : ""}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold">
                      {formatearMoneda(p.salePrice, bazar.currency)}
                    </span>
                    <span
                      className={`block text-xs ${bajo ? "font-semibold text-destructive" : "text-muted-foreground"}`}
                    >
                      {formatearCantidad(p.stock)} {p.unit}
                      {bajo ? " · stock bajo" : ""}
                    </span>
                  </span>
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
