import Link from "next/link";
import type { BazarStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { fechaHoyEnZona } from "@/lib/caja";
import { estadoSuscripcion, type EstadoSuscripcion } from "@/lib/suscripciones";

const ESTILO_SUSCRIPCION: Record<EstadoSuscripcion, string> = {
  VIGENTE: "bg-green-600/10 text-green-700",
  POR_VENCER: "bg-amber-600/10 text-amber-700",
  EN_PRUEBA: "bg-sky-600/10 text-sky-700",
  VENCIDA: "bg-destructive/10 text-destructive",
};
const ETIQUETA_SUSCRIPCION: Record<EstadoSuscripcion, string> = {
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  EN_PRUEBA: "En prueba",
  VENCIDA: "Vencida",
};

const POR_PAGINA = 20;

// Lista de bazares (SUPERADMIN): métricas agregadas por tenant, paginada.
// Nunca se muestran productos, ventas individuales ni clientes acá.
export default async function BazaresPage({
  searchParams,
}: {
  searchParams: { q?: string; estado?: string; suscripcion?: string; pagina?: string };
}) {
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const q = searchParams.q?.trim() ?? "";
  const estado =
    searchParams.estado === "ACTIVO" || searchParams.estado === "SUSPENDIDO"
      ? (searchParams.estado as BazarStatus)
      : undefined;

  const where: Prisma.BazarWhereInput = {
    ...(estado ? { status: estado } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { slug: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const suscripcionFiltro =
    searchParams.suscripcion === "VIGENTE" ||
    searchParams.suscripcion === "POR_VENCER" ||
    searchParams.suscripcion === "EN_PRUEBA" ||
    searchParams.suscripcion === "VENCIDA"
      ? (searchParams.suscripcion as EstadoSuscripcion)
      : undefined;

  const includeConteos = {
    _count: { select: { users: true, sales: true, products: true } },
  } as const;

  let total: number;
  let bazares;
  if (suscripcionFiltro) {
    // El estado de suscripción se calcula por bazar (su propia zona horaria):
    // se filtran en memoria y se pagina el resultado.
    const todos = await prisma.bazar.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: includeConteos,
    });
    const filtrados = todos.filter(
      (b) =>
        estadoSuscripcion(b, fechaHoyEnZona(b.timezone)).estado === suscripcionFiltro,
    );
    total = filtrados.length;
    bazares = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  } else {
    [total, bazares] = await Promise.all([
      prisma.bazar.count({ where }),
      prisma.bazar.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (pagina - 1) * POR_PAGINA,
        take: POR_PAGINA,
        include: includeConteos,
      }),
    ]);
  }

  // Volumen de ventas COMPLETADAS por bazar (agregado, sin detalle).
  const agregados = bazares.length
    ? await prisma.sale.groupBy({
        by: ["bazarId"],
        where: {
          status: "COMPLETADA",
          bazarId: { in: bazares.map((b) => b.id) },
        },
        _count: { _all: true },
        _sum: { total: true },
      })
    : [];
  const porBazar = new Map(agregados.map((a) => [a.bazarId, a]));

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (estado) params.set("estado", estado);
    if (suscripcionFiltro) params.set("suscripcion", suscripcionFiltro);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/admin/bazares${qs ? `?${qs}` : ""}`;
  };

  const claseInput =
    "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Bazares</h1>
          <p className="text-sm text-muted-foreground">
            {total} bazar{total === 1 ? "" : "es"} en la plataforma
          </p>
        </div>
        <Link
          href="/admin/bazares/nuevo"
          className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Nuevo bazar
        </Link>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre o slug…"
          className={`${claseInput} min-w-52 flex-1 sm:max-w-xs`}
        />
        <select name="estado" defaultValue={estado ?? ""} className={claseInput}>
          <option value="">Todos los estados</option>
          <option value="ACTIVO">Activos</option>
          <option value="SUSPENDIDO">Suspendidos</option>
        </select>
        <select name="suscripcion" defaultValue={suscripcionFiltro ?? ""} className={claseInput}>
          <option value="">Suscripción: todas</option>
          <option value="VIGENTE">Vigentes</option>
          <option value="POR_VENCER">Por vencer</option>
          <option value="EN_PRUEBA">En prueba</option>
          <option value="VENCIDA">Vencidas</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Buscar
        </button>
      </form>

      {bazares.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          No hay bazares para este filtro todavía.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Bazar</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 font-medium">Suscripción</th>
                <th className="px-3 py-2 font-medium">Usuarios</th>
                <th className="px-3 py-2 font-medium">Ventas (histórico)</th>
                <th className="px-3 py-2 font-medium">Productos</th>
                <th className="px-3 py-2 font-medium">Creado</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {bazares.map((bazar) => {
                const ventas = porBazar.get(bazar.id);
                const sus = estadoSuscripcion(bazar, fechaHoyEnZona(bazar.timezone));
                return (
                  <tr key={bazar.id} className="border-t">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {bazar.logoUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={bazar.logoUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded object-cover"
                          />
                        )}
                        <div>
                          <Link
                            href={`/admin/bazares/${bazar.id}`}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {bazar.name}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {bazar.slug} · {bazar.currency} · {bazar.timezone}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          bazar.status === "ACTIVO"
                            ? "rounded-full bg-green-600/10 px-2 py-0.5 text-xs font-medium text-green-700"
                            : "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
                        }
                      >
                        {bazar.status === "ACTIVO" ? "Activo" : "Suspendido"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTILO_SUSCRIPCION[sus.estado]}`}
                      >
                        {ETIQUETA_SUSCRIPCION[sus.estado]}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {formatearMoneda(bazar.subscriptionFee, bazar.subscriptionCurrency)} · {bazar.subscriptionPeriodDays}d
                      </span>
                    </td>
                    <td className="px-3 py-2">{bazar._count.users}</td>
                    <td className="px-3 py-2">
                      {ventas?._count._all ?? 0}
                      {ventas?._sum.total
                        ? ` · ${formatearMoneda(ventas._sum.total, bazar.currency)}`
                        : ""}
                    </td>
                    <td className="px-3 py-2">{bazar._count.products}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {formatearFecha(bazar.createdAt, bazar.timezone)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Link
                        href={`/admin/bazares/${bazar.id}`}
                        className="text-sm font-medium underline underline-offset-4"
                      >
                        Ver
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
          {pagina > 1 && <Link href={urlPagina(pagina - 1)} className="underline underline-offset-4">← Anterior</Link>}
          <span className="text-muted-foreground">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas && (
            <Link href={urlPagina(pagina + 1)} className="underline underline-offset-4">Siguiente →</Link>
          )}
        </nav>
      )}
    </section>
  );
}
