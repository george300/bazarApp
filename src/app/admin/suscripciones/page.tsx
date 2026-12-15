import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { fechaHoyEnZona } from "@/lib/caja";
import { aFechaISO, estadoSuscripcion, type EstadoSuscripcion } from "@/lib/suscripciones";

const POR_PAGINA = 20;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const ESTILO: Record<EstadoSuscripcion, string> = {
  VIGENTE: "bg-green-600/10 text-green-700",
  POR_VENCER: "bg-amber-600/10 text-amber-700",
  EN_PRUEBA: "bg-sky-600/10 text-sky-700",
  VENCIDA: "bg-destructive/10 text-destructive",
};
const ETIQUETA: Record<EstadoSuscripcion, string> = {
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  EN_PRUEBA: "En prueba",
  VENCIDA: "Vencida",
};

// Suscripciones de todos los bazares: estado, cuota, saldo a favor,
// último abono y total histórico. El alta de abonos va en el detalle del bazar.
export default async function SuscripcionesPage({
  searchParams,
}: {
  searchParams: { estado?: string; pagina?: string };
}) {
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const filtro =
    searchParams.estado === "VIGENTE" ||
    searchParams.estado === "POR_VENCER" ||
    searchParams.estado === "EN_PRUEBA" ||
    searchParams.estado === "VENCIDA"
      ? (searchParams.estado as EstadoSuscripcion)
      : undefined;

  const bazares = await prisma.bazar.findMany({
    orderBy: { name: "asc" },
    include: {
      subscriptionPayments: {
        orderBy: { paidAt: "desc" },
        take: 1,
        select: { amount: true, paidAt: true },
      },
      _count: { select: { subscriptionPayments: true } },
    },
  });

  const conEstado = bazares.map((b) => ({
    bazar: b,
    sus: estadoSuscripcion(b, fechaHoyEnZona(b.timezone)),
  }));
  const filtrados = filtro
    ? conEstado.filter((x) => x.sus.estado === filtro)
    : conEstado;
  const total = filtrados.length;
  const paginaItems = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (filtro) params.set("estado", filtro);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/admin/suscripciones${qs ? `?${qs}` : ""}`;
  };

  const vencidos = conEstado.filter((x) => x.sus.estado === "VENCIDA").length;
  const porVencer = conEstado.filter((x) => x.sus.estado === "POR_VENCER").length;

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-bold">Suscripciones y abonos</h1>
        <p className="text-sm text-muted-foreground">
          {total} bazar{total === 1 ? "" : "es"} · {vencidos} vencida
          {vencidos === 1 ? "" : "s"} · {porVencer} por vencer. Sin abono que cubra la
          cuota (ni prueba vigente), el bazar no puede acceder.
        </p>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <select name="estado" defaultValue={filtro ?? ""} className={claseInput}>
          <option value="">Todos los estados</option>
          <option value="VIGENTE">Vigentes</option>
          <option value="POR_VENCER">Por vencer</option>
          <option value="EN_PRUEBA">En prueba</option>
          <option value="VENCIDA">Vencidas</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Filtrar
        </button>
      </form>

      {paginaItems.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin bazares para este filtro.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Bazar</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 font-medium">Cuota</th>
                <th className="px-3 py-2 font-medium">Cubierto hasta</th>
                <th className="px-3 py-2 font-medium">Período</th>
                <th className="px-3 py-2 font-medium">Último abono</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {paginaItems.map(({ bazar: b, sus }) => {
                const ultimo = b.subscriptionPayments[0];
                return (
                  <tr key={b.id} className="border-t">
                    <td className="px-3 py-2">
                      <Link
                        href={`/admin/bazares/${b.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {b.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{b.slug}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTILO[sus.estado]}`}>
                        {ETIQUETA[sus.estado]}
                      </span>
                      {sus.diasRestantes !== null && (
                        <span className="block text-xs text-muted-foreground">
                          {sus.diasRestantes} día(s)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {formatearMoneda(b.subscriptionFee, b.subscriptionCurrency)}
                    </td>
                    <td className="px-3 py-2">{aFechaISO(b.subscriptionPaidThrough) ?? "—"}</td>
                    <td className="px-3 py-2">{b.subscriptionPeriodDays} días</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {ultimo
                        ? `${formatearFecha(ultimo.paidAt, b.timezone)} · ${formatearMoneda(ultimo.amount, b.subscriptionCurrency)}`
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Link
                        href={`/admin/bazares/${b.id}#suscripcion`}
                        className="text-sm font-medium underline underline-offset-4"
                      >
                        Abonar
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
