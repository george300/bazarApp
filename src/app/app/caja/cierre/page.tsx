import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { fechaHoyEnZona } from "@/lib/caja";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { CierreForm } from "../cierre-form";

// Cierre de caja diario con arqueo: historial de cierres DEL bazar.
// El efectivo esperado lo calcula el servidor desde los movimientos del día.
export default async function CierreCajaPage() {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";
  const hoy = fechaHoyEnZona(bazar.timezone);

  const cierres = await prisma.cashClosing.findMany({
    where: { bazarId: bazar.id },
    orderBy: { date: "desc" },
    take: 60,
    include: { closedBy: { select: { name: true } } },
  });

  return (
    <section className="flex flex-col gap-6">
      <div>
        <Link href="/app/caja" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Volver a caja
        </Link>
        <h1 className="mt-2 text-xl font-bold">Cierre de caja diario</h1>
        <p className="text-sm text-muted-foreground">
          {bazar.name} · un cierre por día (según la zona horaria del bazar).
        </p>
      </div>

      {esAdmin && (
        <div className="rounded-lg border p-4">
          <h2 className="mb-3 font-semibold">Cerrar un día</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            El esperado sale de los movimientos en efectivo del día (ventas, cobros,
            compras y gastos). Cargá el efectivo contado del arqueo.
          </p>
          <CierreForm fechaHoy={hoy} />
        </div>
      )}

      <div>
        <h2 className="mb-3 font-semibold">Historial de cierres</h2>
        {cierres.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay cierres registrados.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cierres.map((c) => (
              <li key={c.id} className="rounded-lg border px-3 py-2 text-sm">
                <p className="font-medium">{formatearFecha(c.date, bazar.timezone)}</p>
                <p className="text-xs text-muted-foreground">
                  Inicial {formatearMoneda(c.openingBalance, bazar.currency)} · Ventas efectivo{" "}
                  {formatearMoneda(c.cashSalesTotal, bazar.currency)} · Otros ing.{" "}
                  {formatearMoneda(c.otherIncome, bazar.currency)} · Egresos{" "}
                  {formatearMoneda(c.expenses, bazar.currency)}
                </p>
                <p className="mt-1">
                  Esperado <strong>{formatearMoneda(c.expectedCash, bazar.currency)}</strong> ·
                  Contado{" "}
                  <strong>
                    {c.countedCash ? formatearMoneda(c.countedCash, bazar.currency) : "—"}
                  </strong>{" "}
                  · Diferencia{" "}
                  <span
                    className={
                      c.difference && !c.difference.isZero()
                        ? "font-semibold text-destructive"
                        : "font-semibold"
                    }
                  >
                    {c.difference ? formatearMoneda(c.difference, bazar.currency) : "—"}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Banco al cierre:{" "}
                  {c.bankBalanceSnapshot
                    ? formatearMoneda(c.bankBalanceSnapshot, bazar.currency)
                    : "—"}{" "}
                  · cerrado por {c.closedBy.name} · {formatearFecha(c.closedAt, bazar.timezone, true)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
