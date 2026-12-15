import Link from "next/link";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import {
  fechaHoyEnZona,
  rangoDiaEnZona,
  rangoMesEnZona,
  resumirMovimientosDia,
} from "@/lib/caja";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { asegurarCategoriasSemilla } from "@/server/services/caja.service";
import { MovimientoCajaForm } from "./movimiento-form";

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

// Caja del día/mes del bazar: saldos, resumen del día, totales del mes,
// movimientos del día y registro manual (solo ADMIN_BAZAR).
export default async function CajaPage({
  searchParams,
}: {
  searchParams: { fecha?: string; mes?: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";
  await asegurarCategoriasSemilla(bazar.id);

  const hoy = fechaHoyEnZona(bazar.timezone);
  const fecha = searchParams.fecha && FECHA_RE.test(searchParams.fecha) ? searchParams.fecha : hoy;
  const mes =
    searchParams.mes && /^\d{4}-\d{2}$/.test(searchParams.mes)
      ? searchParams.mes
      : fecha.slice(0, 7);

  const rangoDia = rangoDiaEnZona(fecha, bazar.timezone);
  const rangoMes = rangoMesEnZona(mes, bazar.timezone);
  const fechaDb = new Date(`${fecha}T12:00:00.000Z`);

  const [movimientosDia, totalesMes, ventasMes, cajaPorTipo, bancoPorTipo, categorias, cierreDia] =
    await Promise.all([
      prisma.cashMovement.findMany({
        where: {
          bazarId: bazar.id,
          date: { gte: rangoDia.desde, lt: rangoDia.hasta },
        },
        orderBy: { date: "desc" },
        take: 100,
        include: { user: { select: { name: true } } },
      }),
      prisma.cashMovement.groupBy({
        by: ["type", "paymentMethod"],
        where: { bazarId: bazar.id, date: { gte: rangoMes.desde, lt: rangoMes.hasta } },
        _sum: { amount: true },
      }),
      prisma.sale.aggregate({
        where: {
          bazarId: bazar.id,
          status: "COMPLETADA",
          createdAt: { gte: rangoMes.desde, lt: rangoMes.hasta },
        },
        _count: { _all: true },
        _sum: { total: true },
      }),
      prisma.cashMovement.groupBy({
        by: ["type"],
        where: { bazarId: bazar.id, paymentMethod: "EFECTIVO" },
        _sum: { amount: true },
      }),
      prisma.bankTransaction.groupBy({
        by: ["type"],
        where: { bazarId: bazar.id },
        _sum: { amount: true },
      }),
      prisma.cashCategory.findMany({
        where: { bazarId: bazar.id, isActive: true },
        orderBy: [{ type: "asc" }, { name: "asc" }],
        select: { id: true, name: true, type: true },
      }),
      prisma.cashClosing.findFirst({
        where: { bazarId: bazar.id, date: fechaDb },
        include: { closedBy: { select: { name: true } } },
      }),
    ]);

  const saldoCaja = cajaPorTipo.reduce((saldo, fila) => {
    const monto = fila._sum.amount ?? new Decimal(0);
    return fila.type === "INGRESO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));

  const saldoBanco = bancoPorTipo.reduce((saldo, fila) => {
    const monto = fila._sum.amount ?? new Decimal(0);
    return fila.type === "DEPOSITO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));

  const resumenDia = resumirMovimientosDia(
    movimientosDia
      .filter((m) => m.paymentMethod === "EFECTIVO")
      .map((m) => ({ type: m.type, amount: m.amount, referenceType: m.referenceType })),
    0,
  );

  const totalMes = (tipo: string, metodo: string) =>
    totalesMes
      .filter((f) => f.type === tipo && (f.paymentMethod ?? "") === metodo)
      .reduce((acc, f) => acc.plus(f._sum.amount ?? 0), new Decimal(0));

  const claseInput =
    "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Caja</h1>
        <p className="text-sm text-muted-foreground">{bazar.name}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Saldo en efectivo</dt>
          <dd className="mt-1 text-xl font-bold">{formatearMoneda(saldoCaja, bazar.currency)}</dd>
        </div>
        <Link href="/app/banco" className="rounded-lg border p-3 hover:bg-accent/50">
          <dt className="text-muted-foreground">Saldo banco del barrio</dt>
          <dd className="mt-1 text-xl font-bold">{formatearMoneda(saldoBanco, bazar.currency)}</dd>
        </Link>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Ventas en efectivo del día</dt>
          <dd className="mt-1 font-semibold">
            {formatearMoneda(resumenDia.ventasEfectivoNeto, bazar.currency)}
          </dd>
        </div>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Egresos en efectivo del día</dt>
          <dd className="mt-1 font-semibold text-destructive">
            −{formatearMoneda(resumenDia.gastos, bazar.currency)}
          </dd>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/app/caja/cierre" className="text-sm font-medium underline underline-offset-4">
          Cierre de caja
        </Link>
        <Link href="/app/caja/movimientos" className="text-sm font-medium underline underline-offset-4">
          Todos los movimientos
        </Link>
        <Link href="/app/caja/categorias" className="text-sm font-medium underline underline-offset-4">
          Categorías
        </Link>
      </div>

      {cierreDia && (
        <div className="rounded-lg border p-3 text-sm">
          <p className="font-medium">Cierre del {fecha}</p>
          <p className="mt-1 text-muted-foreground">
            Esperado {formatearMoneda(cierreDia.expectedCash, bazar.currency)} · Contado{" "}
            {cierreDia.countedCash ? formatearMoneda(cierreDia.countedCash, bazar.currency) : "—"} ·
            Diferencia{" "}
            {cierreDia.difference
              ? formatearMoneda(cierreDia.difference, bazar.currency)
              : "—"}{" "}
            · por {cierreDia.closedBy.name}
          </p>
        </div>
      )}

      <form method="get" className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-fecha-view" className="text-sm font-medium">Día</label>
          <input
            id="caja-fecha-view"
            name="fecha"
            type="date"
            defaultValue={fecha}
            className={claseInput}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-mes-view" className="text-sm font-medium">Mes</label>
          <input
            id="caja-mes-view"
            name="mes"
            type="month"
            defaultValue={mes}
            className={claseInput}
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Ver
        </button>
      </form>

      <div className="rounded-lg border p-4">
        <h2 className="font-semibold">Resumen del mes ({mes})</h2>
        <dl className="mt-2 flex flex-col gap-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Ventas completadas</dt>
            <dd>
              {ventasMes._count._all} ·{" "}
              {ventasMes._sum.total ? formatearMoneda(ventasMes._sum.total, bazar.currency) : "—"}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Ingresos efectivo / transferencia</dt>
            <dd>
              {formatearMoneda(totalMes("INGRESO", "EFECTIVO"), bazar.currency)} /{" "}
              {formatearMoneda(totalMes("INGRESO", "TRANSFERENCIA"), bazar.currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Egresos efectivo / transferencia</dt>
            <dd>
              {formatearMoneda(totalMes("EGRESO", "EFECTIVO"), bazar.currency)} /{" "}
              {formatearMoneda(totalMes("EGRESO", "TRANSFERENCIA"), bazar.currency)}
            </dd>
          </div>
        </dl>
      </div>

      {esAdmin && (
        <div className="rounded-lg border p-4">
          <h2 className="mb-3 font-semibold">Registrar ingreso / egreso</h2>
          <MovimientoCajaForm
            fechaHoy={fecha}
            categorias={categorias.map((c) => ({ id: c.id, name: c.name, type: c.type }))}
          />
        </div>
      )}

      <div>
        <h2 className="mb-3 font-semibold">Movimientos del {fecha}</h2>
        {movimientosDia.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin movimientos este día.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {movimientosDia.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{m.description}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {m.categoryName} · {m.paymentMethod ?? "—"} · {m.user.name} ·{" "}
                    {formatearFecha(m.date, bazar.timezone, true)}
                  </span>
                </span>
                <span
                  className={`font-semibold ${m.type === "INGRESO" ? "text-green-700" : "text-destructive"}`}
                >
                  {m.type === "INGRESO" ? "+" : "−"}
                  {formatearMoneda(m.amount, bazar.currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
