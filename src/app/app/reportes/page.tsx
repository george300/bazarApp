import Link from "next/link";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { fechaHoyEnZona, inicioDiaEnZona, rangoDiaEnZona, sumarDiasISO } from "@/lib/caja";
import { formatearCantidad, formatearFecha, formatearMoneda } from "@/lib/format";
import {
  obtenerHistorialEconomico,
  obtenerSerieVentas,
  obtenerTopProductos,
  type TipoHistorial,
} from "@/server/services/reportes.service";
import { VentasChart } from "./ventas-chart";

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// Reportes del bazar: gráfico 7/30 días, top productos, resumen del período
// e historial económico unificado con filtros + exportación CSV.
export default async function ReportesPage({
  searchParams,
}: {
  searchParams: { dias?: string; desde?: string; hasta?: string; usuarioId?: string; tipo?: string };
}) {
  const { bazar } = await getCurrentBazar();

  const hoy = fechaHoyEnZona(bazar.timezone);
  const dias = searchParams.dias === "30" ? 30 : 7;

  const desdeISO =
    searchParams.desde && FECHA_RE.test(searchParams.desde)
      ? searchParams.desde
      : sumarDiasISO(hoy, -29);
  const hastaISO =
    searchParams.hasta && FECHA_RE.test(searchParams.hasta) ? searchParams.hasta : hoy;
  const tipo: TipoHistorial =
    searchParams.tipo === "VENTA" ||
    searchParams.tipo === "COMPRA" ||
    searchParams.tipo === "CAJA" ||
    searchParams.tipo === "BANCO" ||
    searchParams.tipo === "FIADO_PAGO"
      ? searchParams.tipo
      : "TODOS";
  const usuarioId = searchParams.usuarioId || undefined;

  const rango = {
    desde: inicioDiaEnZona(desdeISO, bazar.timezone),
    hasta: rangoDiaEnZona(hastaISO, bazar.timezone).hasta,
  };

  const [serie, top30, usuarios, historial, ventasPeriodo, comprasPeriodo, cajaPeriodo, bancoPeriodo] =
    await Promise.all([
      obtenerSerieVentas(bazar.id, bazar.timezone, dias),
      obtenerTopProductos(bazar.id, inicioDiaEnZona(sumarDiasISO(hoy, -29), bazar.timezone), 10),
      prisma.user.findMany({
        where: { bazarId: bazar.id },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      obtenerHistorialEconomico(bazar.id, { ...rango, usuarioId, tipo }),
      prisma.sale.groupBy({
        by: ["paymentMethod"],
        where: {
          bazarId: bazar.id,
          status: "COMPLETADA",
          createdAt: { gte: rango.desde, lt: rango.hasta },
        },
        _sum: { total: true },
        _count: { _all: true },
      }),
      prisma.purchase.aggregate({
        where: {
          bazarId: bazar.id,
          status: "REGISTRADA",
          date: { gte: rango.desde, lt: rango.hasta },
        },
        _count: { _all: true },
        _sum: { total: true },
      }),
      prisma.cashMovement.groupBy({
        by: ["type"],
        where: { bazarId: bazar.id, date: { gte: rango.desde, lt: rango.hasta } },
        _sum: { amount: true },
      }),
      prisma.bankTransaction.groupBy({
        by: ["type"],
        where: { bazarId: bazar.id, date: { gte: rango.desde, lt: rango.hasta } },
        _sum: { amount: true },
      }),
    ]);

  const suma = (
    filas: { _sum: { amount: Decimal | null } }[],
    tipoBuscado: string,
    clave: "type",
  ) =>
    filas
      .filter((f) => (f as unknown as Record<string, unknown>)[clave] === tipoBuscado)
      .reduce((acc, f) => acc.plus(f._sum.amount ?? 0), new Decimal(0));

  const ventasTotal = ventasPeriodo.reduce((acc, f) => acc.plus(f._sum.total ?? 0), new Decimal(0));
  const ventasCantidad = ventasPeriodo.reduce((acc, f) => acc + f._count._all, 0);

  const exportParams = new URLSearchParams({
    desde: desdeISO,
    hasta: hastaISO,
    tipo,
  });
  if (usuarioId) exportParams.set("usuarioId", usuarioId);

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Reportes</h1>
        <p className="text-sm text-muted-foreground">{bazar.name} · {bazar.currency}</p>
      </div>

      <div className="rounded-lg border p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Ventas diarias</h2>
          <form method="get" className="flex items-center gap-2">
            <input type="hidden" name="desde" value={desdeISO} />
            <input type="hidden" name="hasta" value={hastaISO} />
            <input type="hidden" name="tipo" value={tipo} />
            {usuarioId && <input type="hidden" name="usuarioId" value={usuarioId} />}
            <label htmlFor="reportes-dias" className="text-sm text-muted-foreground">Período</label>
            <select
              id="reportes-dias"
              name="dias"
              defaultValue={String(dias)}
              className={claseInput}
            >
              <option value="7">7 días</option>
              <option value="30">30 días</option>
            </select>
            <button
              type="submit"
              className="inline-flex h-10 items-center rounded-md border border-input bg-background px-3 text-sm font-medium shadow-sm hover:bg-accent"
            >
              Ver
            </button>
          </form>
        </div>
        <VentasChart datos={serie} moneda={bazar.currency} />
        <ul className="mt-2 flex flex-col gap-0.5 text-sm">
          {serie.map((p) => (
            <li key={p.fecha} className="flex justify-between">
              <span className="text-muted-foreground">{p.fecha}</span>
              <span>
                {p.cantidad} venta{p.cantidad === 1 ? "" : "s"} ·{" "}
                <strong>{formatearMoneda(p.monto, bazar.currency)}</strong>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-lg border p-3">
        <h2 className="mb-2 font-semibold">
          Resumen {desdeISO} → {hastaISO}
        </h2>
        <dl className="flex flex-col gap-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Ventas completadas</dt>
            <dd>
              {ventasCantidad} · <strong>{formatearMoneda(ventasTotal, bazar.currency)}</strong>
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Compras registradas</dt>
            <dd>
              {comprasPeriodo._count._all} ·{" "}
              {comprasPeriodo._sum.total
                ? formatearMoneda(comprasPeriodo._sum.total, bazar.currency)
                : "—"}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Ingresos / egresos de caja</dt>
            <dd>
              {formatearMoneda(suma(cajaPeriodo, "INGRESO", "type"), bazar.currency)} /{" "}
              {formatearMoneda(suma(cajaPeriodo, "EGRESO", "type"), bazar.currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Banco: depósitos / retiros</dt>
            <dd>
              {formatearMoneda(suma(bancoPeriodo, "DEPOSITO", "type"), bazar.currency)} /{" "}
              {formatearMoneda(suma(bancoPeriodo, "RETIRO", "type"), bazar.currency)}
            </dd>
          </div>
        </dl>
      </div>

      {top30.length > 0 && (
        <div className="rounded-lg border p-3">
          <h2 className="mb-2 font-semibold">Top productos (30 días)</h2>
          <ol className="flex flex-col gap-1 text-sm">
            {top30.map((p, i) => (
              <li key={p.nombre} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {i + 1}. {p.nombre}{" "}
                  <span className="text-xs text-muted-foreground">
                    ×{formatearCantidad(p.cantidad)} en {p.ventas} venta{p.ventas === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="font-semibold">{formatearMoneda(p.monto, bazar.currency)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Historial económico</h2>
          <a
            href={`/api/reportes/export?${exportParams.toString()}`}
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Exportar CSV
          </a>
        </div>

        <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="dias" value={String(dias)} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rep-desde" className="text-sm font-medium">Desde</label>
            <input id="rep-desde" name="desde" type="date" defaultValue={desdeISO} className={claseInput} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rep-hasta" className="text-sm font-medium">Hasta</label>
            <input id="rep-hasta" name="hasta" type="date" defaultValue={hastaISO} className={claseInput} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rep-usuario" className="text-sm font-medium">Usuario</label>
            <select id="rep-usuario" name="usuarioId" defaultValue={usuarioId ?? ""} className={claseInput}>
              <option value="">Todos</option>
              {usuarios.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rep-tipo" className="text-sm font-medium">Tipo</label>
            <select id="rep-tipo" name="tipo" defaultValue={tipo} className={claseInput}>
              <option value="TODOS">Todos</option>
              <option value="VENTA">Ventas</option>
              <option value="COMPRA">Compras</option>
              <option value="CAJA">Caja manual</option>
              <option value="FIADO_PAGO">Cobros de fiado</option>
              <option value="BANCO">Banco</option>
            </select>
          </div>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
          >
            Filtrar
          </button>
        </form>

        {historial.length === 0 ? (
          <p className="rounded-lg border p-4 text-sm text-muted-foreground">
            Sin movimientos para este filtro.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {historial.map((e) => {
              const contenido = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {e.etiqueta} · {e.detalle}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatearFecha(e.fecha, bazar.timezone, true)} · {e.usuario}
                    </span>
                  </span>
                  <span
                    className={`font-semibold ${
                      Number(e.monto) > 0
                        ? "text-green-700"
                        : Number(e.monto) < 0
                          ? "text-destructive"
                          : "text-muted-foreground"
                    }`}
                  >
                    {formatearMoneda(e.monto, bazar.currency)}
                  </span>
                </>
              );
              return (
                <li key={e.id} className="rounded-lg border px-3 py-2 text-sm">
                  {e.href ? (
                    <Link href={e.href} className="flex items-center justify-between gap-3">
                      {contenido}
                    </Link>
                  ) : (
                    <div className="flex items-center justify-between gap-3">{contenido}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          El CSV exporta este mismo historial filtrado. Abrilo con Excel o Sheets.
        </p>
      </div>
    </section>
  );
}
