import Link from "next/link";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { inicioDiaEnZona, rangoDiaEnZona, sumarDiasISO, fechaHoyEnZona } from "@/lib/caja";
import { formatearMoneda } from "@/lib/format";
import { obtenerSerieVentas, obtenerTopProductos } from "@/server/services/reportes.service";
import { VentasChart } from "./reportes/ventas-chart";

// Dashboard del bazar: KPIs del día (zona del bazar), saldos, gráfico de
// ventas 7 días y top productos 30 días. Todo filtrado por bazarId de sesión.
export default async function BazarHomePage() {
  const { bazar, user } = await getCurrentBazar();

  const hoy = fechaHoyEnZona(bazar.timezone);
  const rangoHoy = rangoDiaEnZona(hoy, bazar.timezone);
  const desde30 = inicioDiaEnZona(sumarDiasISO(hoy, -29), bazar.timezone);

  const [ventasHoy, cajaHoy, cajaPorTipo, bancoPorTipo, totalProductos, alertas, serie7, top, recientes] =
    await Promise.all([
      prisma.sale.aggregate({
        where: {
          bazarId: bazar.id,
          status: "COMPLETADA",
          createdAt: { gte: rangoHoy.desde, lt: rangoHoy.hasta },
        },
        _count: { _all: true },
        _sum: { total: true },
      }),
      prisma.cashMovement.groupBy({
        by: ["type"],
        where: {
          bazarId: bazar.id,
          date: { gte: rangoHoy.desde, lt: rangoHoy.hasta },
        },
        _sum: { amount: true },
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
      prisma.product.count({ where: { bazarId: bazar.id, isActive: true } }),
      prisma.$queryRaw<{ total: bigint }[]>`
        SELECT COUNT(*) AS total FROM "Product"
        WHERE "bazarId" = ${bazar.id} AND "isActive" = true AND "stock" <= "minStock"
      `,
      obtenerSerieVentas(bazar.id, bazar.timezone, 7),
      obtenerTopProductos(bazar.id, desde30, 5),
      prisma.sale.findMany({
        where: { bazarId: bazar.id },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { customer: { select: { name: true } } },
      }),
    ]);

  const alertasCount = Number(alertas[0]?.total ?? 0);
  const sumaCajaHoy = (tipo: string) =>
    cajaHoy.find((f) => f.type === tipo)?._sum.amount ?? new Decimal(0);

  const saldoCaja = cajaPorTipo.reduce((saldo, fila) => {
    const monto = fila._sum.amount ?? new Decimal(0);
    return fila.type === "INGRESO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));
  const saldoBanco = bancoPorTipo.reduce((saldo, fila) => {
    const monto = fila._sum.amount ?? new Decimal(0);
    return fila.type === "DEPOSITO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">Hola, {user.name}</h1>
        <p className="text-sm text-muted-foreground">
          <strong>{bazar.name}</strong> · {bazar.currency} ·{" "}
          {user.role === "ADMIN_BAZAR" ? "Admin" : "Empleado"}
          {bazar.status !== "ACTIVO" ? " · suspendido" : ""}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Ventas de hoy</dt>
          <dd className="mt-1 text-xl font-bold">
            {ventasHoy._sum.total ? formatearMoneda(ventasHoy._sum.total, bazar.currency) : "$0"}
          </dd>
          <p className="text-xs text-muted-foreground">
            {ventasHoy._count._all} venta{ventasHoy._count._all === 1 ? "" : "s"} completada
            {ventasHoy._count._all === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Ingresos de hoy</dt>
          <dd className="mt-1 text-xl font-bold text-green-700">
            {formatearMoneda(sumaCajaHoy("INGRESO"), bazar.currency)}
          </dd>
          <p className="text-xs text-muted-foreground">incluye ventas y cobros</p>
        </div>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Egresos de hoy</dt>
          <dd className="mt-1 text-xl font-bold text-destructive">
            {formatearMoneda(sumaCajaHoy("EGRESO"), bazar.currency)}
          </dd>
          <p className="text-xs text-muted-foreground">compras, gastos y anulaciones</p>
        </div>
        <Link href="/app/productos/alertas" className="rounded-lg border p-3 hover:bg-accent/50">
          <dt className="text-muted-foreground">En stock bajo</dt>
          <dd className={`mt-1 text-xl font-bold ${alertasCount > 0 ? "text-destructive" : ""}`}>
            {alertasCount}
          </dd>
          <p className="text-xs text-muted-foreground">{totalProductos} productos activos</p>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <Link href="/app/caja" className="rounded-lg border p-3 hover:bg-accent/50">
          <span className="block text-muted-foreground">Efectivo en caja</span>
          <span className="mt-1 block text-xl font-bold">
            {formatearMoneda(saldoCaja, bazar.currency)}
          </span>
        </Link>
        <Link href="/app/banco" className="rounded-lg border p-3 hover:bg-accent/50">
          <span className="block text-muted-foreground">Banco del barrio</span>
          <span className="mt-1 block text-xl font-bold">
            {formatearMoneda(saldoBanco, bazar.currency)}
          </span>
        </Link>
      </div>

      <div className="rounded-lg border p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Ventas — últimos 7 días</h2>
          <Link href="/app/reportes" className="text-sm font-medium underline underline-offset-4">
            Reportes →
          </Link>
        </div>
        <VentasChart datos={serie7} moneda={bazar.currency} />
      </div>

      {top.length > 0 && (
        <div className="rounded-lg border p-3">
          <h2 className="mb-2 font-semibold">Top productos (30 días)</h2>
          <ol className="flex flex-col gap-1 text-sm">
            {top.map((p, i) => (
              <li key={p.nombre} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {i + 1}. {p.nombre}{" "}
                  <span className="text-xs text-muted-foreground">×{p.cantidad}</span>
                </span>
                <span className="font-semibold">{formatearMoneda(p.monto, bazar.currency)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {recientes.length > 0 && (
        <div className="rounded-lg border p-3">
          <h2 className="mb-2 font-semibold">Ventas recientes</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {recientes.map((v) => (
              <li key={v.id}>
                <Link
                  href={`/app/ventas/${v.id}`}
                  className="flex items-center justify-between gap-3 hover:underline"
                >
                  <span className="truncate">
                    #{v.ticketNumber} · {v.paymentMethod}
                    {v.customer ? ` · ${v.customer.name}` : ""}
                    {v.status === "ANULADA" ? " (anulada)" : ""}
                  </span>
                  <span className="font-semibold">{formatearMoneda(v.total, bazar.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
