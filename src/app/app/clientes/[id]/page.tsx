import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { calcularSaldoCliente } from "@/lib/clientes-saldo";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { ClienteForm } from "../cliente-form";
import { PagoFiadoForm } from "../pago-fiado-form";
import { ClienteActivoForm } from "../cliente-activo-form";

const ETIQUETA_ENTRADA: Record<string, string> = {
  CARGO_FIADO: "Cargo por venta fiada",
  PAGO_FIADO: "Pago",
  ANULACION_FIADO: "Anulación de cargo",
};

// Ficha de cliente: SIEMPRE con { id, bazarId } de la sesión.
// Muestra saldo (ledger), historial de compras y movimientos de la cuenta.
export default async function ClienteDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";

  const cliente = await prisma.customer.findFirst({
    where: { id: params.id, bazarId: bazar.id },
    include: {
      ledgerEntries: {
        orderBy: { date: "desc" },
        take: 50,
        include: { user: { select: { name: true } } },
      },
      sales: {
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          ticketNumber: true,
          status: true,
          paymentMethod: true,
          total: true,
          createdAt: true,
        },
      },
    },
  });
  if (!cliente) notFound();

  const saldo = calcularSaldoCliente(cliente.ledgerEntries);
  const debe = saldo.gt(0);

  return (
    <section className="flex flex-col gap-8">
      <div>
        <Link
          href="/app/clientes"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a clientes
        </Link>
        <h1 className="mt-2 text-xl font-bold">
          {cliente.name}
          {!cliente.isActive && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">(inactivo)</span>
          )}
        </h1>
        <p className="text-sm text-muted-foreground">
          {[
            cliente.documentId ? `Cédula ${cliente.documentId}` : null,
            cliente.phone,
            cliente.email,
            cliente.address,
          ]
            .filter(Boolean)
            .join(" · ") || "sin datos de contacto"}
        </p>
        {cliente.notes && <p className="mt-1 text-sm text-muted-foreground">{cliente.notes}</p>}
      </div>

      <div className={`rounded-lg border p-4 ${debe ? "border-destructive/40" : ""}`}>
        <p className="text-sm text-muted-foreground">Saldo de fiado</p>
        <p className={`mt-1 text-2xl font-bold ${debe ? "text-destructive" : ""}`}>
          {formatearMoneda(saldo, bazar.currency)}
        </p>
        {cliente.creditLimit && (
          <p className="text-xs text-muted-foreground">
            Límite de crédito: {formatearMoneda(cliente.creditLimit, bazar.currency)}
          </p>
        )}
        {debe && (
          <div className="mt-3">
            <PagoFiadoForm clienteId={cliente.id} />
          </div>
        )}
      </div>

      {esAdmin && (
        <div className="rounded-lg border p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Datos del cliente</h2>
            <ClienteActivoForm clienteId={cliente.id} activo={cliente.isActive} />
          </div>
          <ClienteForm
            modo="editar"
            clienteId={cliente.id}
            valores={{
              name: cliente.name,
              documentId: cliente.documentId ?? "",
              phone: cliente.phone ?? "",
              email: cliente.email ?? "",
              address: cliente.address ?? "",
              notes: cliente.notes ?? "",
              creditLimit: cliente.creditLimit?.toString() ?? "",
            }}
          />
        </div>
      )}

      <div>
        <h2 className="mb-3 font-semibold">Historial de compras</h2>
        {cliente.sales.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no tiene compras.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cliente.sales.map((v) => (
              <li key={v.id}>
                <Link
                  href={`/app/ventas/${v.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm hover:bg-accent/50"
                >
                  <span>
                    Ticket #{v.ticketNumber} · {v.paymentMethod}
                    {v.status === "ANULADA" ? " (anulada)" : ""}
                    <span className="block text-xs text-muted-foreground">
                      {formatearFecha(v.createdAt, bazar.timezone, true)}
                    </span>
                  </span>
                  <span className="font-semibold">{formatearMoneda(v.total, bazar.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h2 className="mb-3 font-semibold">Cuenta corriente</h2>
        {cliente.ledgerEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin movimientos de fiado.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cliente.ledgerEntries.map((e) => (
              <li key={e.id} className="rounded-lg border px-3 py-2 text-sm">
                <p className="font-medium">
                  {ETIQUETA_ENTRADA[e.type] ?? e.type} · {formatearMoneda(e.amount, bazar.currency)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {e.notes ? `${e.notes} · ` : ""}
                  {e.user.name} · {formatearFecha(e.date, bazar.timezone, true)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
