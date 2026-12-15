import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { formatearCantidad, formatearFecha, formatearMoneda } from "@/lib/format";
import { AnularVentaForm } from "./anular-venta-form";

const ETIQUETA_METODO: Record<string, string> = {
  EFECTIVO: "Efectivo",
  TRANSFERENCIA: "Transferencia",
  FIADO: "Fiado",
};

// Detalle de venta:SIEMPRE con { id, bazarId } de la sesión.
// Si la venta es de otro bazar, notFound() sin confirmar su existencia.
export default async function VentaDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";

  const venta = await prisma.sale.findFirst({
    where: { id: params.id, bazarId: bazar.id },
    include: {
      items: { orderBy: { createdAt: "asc" } },
      customer: { select: { id: true, name: true } },
      seller: { select: { name: true } },
      annulledBy: { select: { name: true } },
    },
  });
  if (!venta) notFound();

  return (
    <section className="flex flex-col gap-6">
      <div>
        <Link
          href="/app/ventas"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a ventas
        </Link>
        <h1 className="mt-2 text-xl font-bold">
          Ticket #{venta.ticketNumber}
          {venta.status === "ANULADA" && (
            <span className="ml-2 text-sm font-medium text-destructive">(anulada)</span>
          )}
        </h1>
        <p className="text-sm text-muted-foreground">
          {formatearFecha(venta.createdAt, bazar.timezone, true)} · {ETIQUETA_METODO[venta.paymentMethod]} · vendido por{" "}
          {venta.seller.name}
          {venta.customer && (
            <>
              {" · cliente: "}
              <Link href={`/app/clientes/${venta.customer.id}`} className="underline underline-offset-4">
                {venta.customer.name}
              </Link>
            </>
          )}
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {venta.items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-medium">{item.productName}</span>
              <span className="block text-xs text-muted-foreground">
                {item.sku ? `${item.sku} · ` : ""}
                {formatearCantidad(item.quantity)} × {formatearMoneda(item.unitPrice, bazar.currency)}
              </span>
            </span>
            <span className="font-semibold">{formatearMoneda(item.subtotal, bazar.currency)}</span>
          </li>
        ))}
      </ul>

      <dl className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd>{formatearMoneda(venta.subtotal, bazar.currency)}</dd>
        </div>
        {venta.discount.gt(0) && (
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Descuento</dt>
            <dd>−{formatearMoneda(venta.discount, bazar.currency)}</dd>
          </div>
        )}
        <div className="flex justify-between text-base font-bold">
          <dt>Total</dt>
          <dd>{formatearMoneda(venta.total, bazar.currency)}</dd>
        </div>
        {venta.notes && (
          <p className="pt-1 text-muted-foreground">{venta.notes}</p>
        )}
      </dl>

      {venta.status === "ANULADA" && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p className="font-medium text-destructive">Venta anulada</p>
          <p className="mt-1 text-muted-foreground">
            Por {venta.annulledBy?.name ?? "—"}
            {venta.annulledAt ? ` · ${formatearFecha(venta.annulledAt, bazar.timezone, true)}` : ""}
            {venta.annulmentReason ? ` · Motivo: ${venta.annulmentReason}` : ""}
          </p>
        </div>
      )}

      {esAdmin && venta.status === "COMPLETADA" && (
        <div className="rounded-lg border border-destructive/30 p-4">
          <h2 className="mb-1 font-semibold">Anular venta</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Revierte el stock, el movimiento de caja (o el fiado) y queda registrado con tu usuario y el motivo.
          </p>
          <AnularVentaForm ventaId={venta.id} />
        </div>
      )}
    </section>
  );
}
