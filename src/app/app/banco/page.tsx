import Link from "next/link";
import type { BankTransactionType } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { conBazarId } from "@/lib/authz";
import { fechaHoyEnZona, rangoMesEnZona } from "@/lib/caja";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { BancoForm } from "./banco-form";

const POR_PAGINA = 30;
const claseInput =
  "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// Banco del barrio (libreta informal) DEL bazar: saldo automático,
// comparación con el efectivo en caja e historial de depósitos/retiros.
export default async function BancoPage({
  searchParams,
}: {
  searchParams: { tipo?: string; pagina?: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";
  const hoy = fechaHoyEnZona(bazar.timezone);
  const pagina = Math.max(1, Number.parseInt(searchParams.pagina ?? "1", 10) || 1);
  const tipo: BankTransactionType | undefined =
    searchParams.tipo === "DEPOSITO" || searchParams.tipo === "RETIRO"
      ? (searchParams.tipo as BankTransactionType)
      : undefined;

  const rangoMes = rangoMesEnZona(hoy.slice(0, 7), bazar.timezone);

  const where = conBazarId(bazar.id, {
    ...(tipo ? { type: tipo } : {}),
  });

  const [bancoPorTipo, cajaPorTipo, bancoMes, total, movimientos] = await Promise.all([
    prisma.bankTransaction.groupBy({
      by: ["type"],
      where: { bazarId: bazar.id },
      _sum: { amount: true },
    }),
    prisma.cashMovement.groupBy({
      by: ["type"],
      where: { bazarId: bazar.id, paymentMethod: "EFECTIVO" },
      _sum: { amount: true },
    }),
    prisma.bankTransaction.groupBy({
      by: ["type"],
      where: {
        bazarId: bazar.id,
        date: { gte: rangoMes.desde, lt: rangoMes.hasta },
      },
      _sum: { amount: true },
    }),
    prisma.bankTransaction.count({ where }),
    prisma.bankTransaction.findMany({
      where,
      orderBy: { date: "desc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: { user: { select: { name: true } } },
    }),
  ]);

  const saldoBanco = bancoPorTipo.reduce((saldo, fila) => {
    const monto = fila._sum.amount ?? new Decimal(0);
    return fila.type === "DEPOSITO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));

  const saldoCaja = cajaPorTipo.reduce((saldo, fila) => {
    const monto = fila._sum.amount ?? new Decimal(0);
    return fila.type === "INGRESO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));

  const sumaMes = (t: string) =>
    bancoMes.find((f) => f.type === t)?._sum.amount ?? new Decimal(0);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const urlPagina = (p: number) => {
    const params = new URLSearchParams();
    if (tipo) params.set("tipo", tipo);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return `/app/banco${qs ? `?${qs}` : ""}`;
  };

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Banco del barrio</h1>
        <p className="text-sm text-muted-foreground">{bazar.name} · libreta informal</p>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Saldo del banco</dt>
          <dd className="mt-1 text-xl font-bold">{formatearMoneda(saldoBanco, bazar.currency)}</dd>
        </div>
        <Link href="/app/caja" className="rounded-lg border p-3 hover:bg-accent/50">
          <dt className="text-muted-foreground">Efectivo en caja</dt>
          <dd className="mt-1 text-xl font-bold">{formatearMoneda(saldoCaja, bazar.currency)}</dd>
        </Link>
        <div className="rounded-lg border p-3 sm:col-span-2">
          <dt className="text-muted-foreground">Este mes: depósitos / retiros</dt>
          <dd className="mt-1 font-semibold">
            {formatearMoneda(sumaMes("DEPOSITO"), bazar.currency)} /{" "}
            {formatearMoneda(sumaMes("RETIRO"), bazar.currency)}
          </dd>
        </div>
      </div>

      <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
        Los depósitos/retiros del banco no mueven la caja solos: si la plata salió
        físicamente de la caja, registrá también el egreso en{" "}
        <Link href="/app/caja" className="underline underline-offset-4">Caja</Link>{" "}
        (categoría “Depósito al banco”) para que el arqueo cierre bien.
      </p>

      {esAdmin && (
        <div className="rounded-lg border p-4">
          <h2 className="mb-3 font-semibold">Registrar depósito / retiro</h2>
          <BancoForm fechaHoy={hoy} />
        </div>
      )}

      <form method="get" className="flex flex-wrap items-center gap-2">
        <label htmlFor="banco-filtro-tipo" className="text-sm font-medium">Tipo</label>
        <select id="banco-filtro-tipo" name="tipo" defaultValue={tipo ?? ""} className={claseInput}>
          <option value="">Todos</option>
          <option value="DEPOSITO">Depósitos</option>
          <option value="RETIRO">Retiros</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Filtrar
        </button>
      </form>

      <div>
        <h2 className="mb-3 font-semibold">Historial</h2>
        {movimientos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin movimientos para este filtro.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {m.type === "DEPOSITO" ? "Depósito" : "Retiro"}
                    {m.concept ? ` · ${m.concept}` : ""}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatearFecha(m.date, bazar.timezone, true)} · {m.user.name}
                    {m.reference ? ` · ${m.reference}` : ""}
                  </span>
                </span>
                <span
                  className={`font-semibold ${m.type === "DEPOSITO" ? "text-green-700" : "text-destructive"}`}
                >
                  {m.type === "DEPOSITO" ? "+" : "−"}
                  {formatearMoneda(m.amount, bazar.currency)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {totalPaginas > 1 && (
          <nav className="mt-3 flex items-center gap-3 text-sm">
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
      </div>
    </section>
  );
}
