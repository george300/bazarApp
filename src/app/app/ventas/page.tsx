import Link from "next/link";
import type { Prisma, SaleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { conBazarId } from "@/lib/authz";
import { formatearFecha, formatearMoneda } from "@/lib/format";

const POR_PAGINA = 20;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const ETIQUETA_METODO: Record<string, string> = {
  EFECTIVO: "Efectivo",
  TRANSFERENCIA: "Transferencia",
  FIADO: "Fiado",
};

// Historial de ventas DEL bazar de la sesión (siempre conBazarId).
export default async function VentasPage({
  searchParams,
}: {
  searchParams: { ticket?: string; estado?: string; pagina?: string };
}) {
  const { bazar } = await getCurrentBazar();
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const ticketTexto = searchParams.ticket?.trim() ?? "";
  const ticketNumero = /^\d+$/.test(ticketTexto) ? Number(ticketTexto) : undefined;
  const estado =
    searchParams.estado === "COMPLETADA" || searchParams.estado === "ANULADA"
      ? (searchParams.estado as SaleStatus)
      : undefined;

  const where = conBazarId(
    bazar.id,
    {
      ...(estado ? { status: estado } : {}),
      ...(ticketNumero !== undefined ? { ticketNumber: ticketNumero } : {}),
    } as Prisma.SaleWhereInput,
  );

  const [total, ventas] = await Promise.all([
    prisma.sale.count({ where }),
    prisma.sale.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: {
        customer: { select: { name: true } },
        seller: { select: { name: true } },
      },
    }),
  ]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (ticketTexto) params.set("ticket", ticketTexto);
    if (estado) params.set("estado", estado);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/app/ventas${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Ventas</h1>
          <p className="text-sm text-muted-foreground">
            {bazar.name} · {total} venta{total === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/app/clientes" className="text-sm font-medium underline underline-offset-4">
            Clientes
          </Link>
          <Link
            href="/app/ventas/nueva"
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Nueva venta
          </Link>
        </div>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="ticket"
          defaultValue={ticketTexto}
          placeholder="Nro. de ticket…"
          inputMode="numeric"
          className={`${claseInput} w-44`}
        />
        <select name="estado" defaultValue={estado ?? ""} className={claseInput}>
          <option value="">Todos los estados</option>
          <option value="COMPLETADA">Completadas</option>
          <option value="ANULADA">Anuladas</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Buscar
        </button>
      </form>

      {ventas.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin ventas para este filtro.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {ventas.map((v) => (
            <li key={v.id}>
              <Link
                href={`/app/ventas/${v.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-accent/50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    Ticket #{v.ticketNumber}
                    {v.status === "ANULADA" && (
                      <span className="ml-2 text-xs font-normal text-destructive">(anulada)</span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatearFecha(v.createdAt, bazar.timezone, true)} ·{" "}
                    {ETIQUETA_METODO[v.paymentMethod]} · {v.seller.name}
                    {v.customer ? ` · ${v.customer.name}` : ""}
                  </span>
                </span>
                <span className={`font-semibold ${v.status === "ANULADA" ? "text-muted-foreground line-through" : ""}`}>
                  {formatearMoneda(v.total, bazar.currency)}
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
