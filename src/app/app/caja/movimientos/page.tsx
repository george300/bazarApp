import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { conBazarId } from "@/lib/authz";
import { rangoDiaEnZona } from "@/lib/caja";
import { formatearFecha, formatearMoneda } from "@/lib/format";

const POR_PAGINA = 20;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// Historial completo de movimientos de caja DEL bazar, con filtros.
export default async function MovimientosCajaPage({
  searchParams,
}: {
  searchParams: { desde?: string; hasta?: string; tipo?: string; metodo?: string; q?: string; pagina?: string };
}) {
  const { bazar } = await getCurrentBazar();
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const q = searchParams.q?.trim() ?? "";
  const desde =
    searchParams.desde && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.desde)
      ? searchParams.desde
      : undefined;
  const hasta =
    searchParams.hasta && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.hasta)
      ? searchParams.hasta
      : undefined;

  const where = conBazarId(bazar.id, {
    ...(searchParams.tipo === "INGRESO" || searchParams.tipo === "EGRESO"
      ? { type: searchParams.tipo }
      : {}),
    ...(searchParams.metodo === "EFECTIVO" || searchParams.metodo === "TRANSFERENCIA"
      ? { paymentMethod: searchParams.metodo }
      : {}),
    ...(desde || hasta
      ? {
          date: {
            ...(desde ? { gte: rangoDiaEnZona(desde, bazar.timezone).desde } : {}),
            ...(hasta ? { lt: rangoDiaEnZona(hasta, bazar.timezone).hasta } : {}),
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { description: { contains: q, mode: "insensitive" as const } },
            { categoryName: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  } as Prisma.CashMovementWhereInput);

  const [total, movimientos] = await Promise.all([
    prisma.cashMovement.count({ where }),
    prisma.cashMovement.findMany({
      where,
      orderBy: { date: "desc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: { user: { select: { name: true } } },
    }),
  ]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of [
      ["desde", desde],
      ["hasta", hasta],
      ["tipo", searchParams.tipo],
      ["metodo", searchParams.metodo],
      ["q", q || undefined],
    ] as const) {
      if (v) params.set(k, v);
    }
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/app/caja/movimientos${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Link href="/app/caja" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Volver a caja
        </Link>
        <h1 className="mt-2 text-xl font-bold">Movimientos de caja</h1>
        <p className="text-sm text-muted-foreground">
          {bazar.name} · {total} movimiento{total === 1 ? "" : "s"}
        </p>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar descripción o categoría…" className={`${claseInput} min-w-52 flex-1`} />
        <select name="tipo" defaultValue={searchParams.tipo ?? ""} className={claseInput}>
          <option value="">Todos</option>
          <option value="INGRESO">Ingresos</option>
          <option value="EGRESO">Egresos</option>
        </select>
        <select name="metodo" defaultValue={searchParams.metodo ?? ""} className={claseInput}>
          <option value="">Todos los métodos</option>
          <option value="EFECTIVO">Efectivo</option>
          <option value="TRANSFERENCIA">Transferencia</option>
        </select>
        <input name="desde" type="date" defaultValue={desde ?? ""} className={claseInput} aria-label="Desde" />
        <input name="hasta" type="date" defaultValue={hasta ?? ""} className={claseInput} aria-label="Hasta" />
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Filtrar
        </button>
      </form>

      {movimientos.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin movimientos para este filtro.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {movimientos.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">{m.description}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {m.categoryName} · {formatearFecha(m.date, bazar.timezone, true)} · {m.user.name}
                  {m.referenceType ? ` · ref: ${m.referenceType}` : ""}
                </span>
              </span>
              <span className={`font-semibold ${m.type === "INGRESO" ? "text-green-700" : "text-destructive"}`}>
                {m.type === "INGRESO" ? "+" : "−"}
                {formatearMoneda(m.amount, bazar.currency)}
                <span className="block text-right text-xs font-normal text-muted-foreground">
                  {m.paymentMethod ?? ""}
                </span>
              </span>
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
