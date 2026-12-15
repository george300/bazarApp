import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { formatearCantidad, formatearFecha, formatearMoneda } from "@/lib/format";
import { AnularCompraForm } from "./anular-compra-form";

// Detalle de compra: SIEMPRE con { id, bazarId } de la sesión.
export default async function CompraDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";

  const compra = await prisma.purchase.findFirst({
    where: { id: params.id, bazarId: bazar.id },
    include: {
      items: { orderBy: { createdAt: "asc" } },
      supplier: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
    },
  });
  if (!compra) notFound();

  const egreso = await prisma.cashMovement.findFirst({
    where: {
      bazarId: bazar.id,
      referenceType: compra.status === "ANULADA" ? undefined : "COMPRA",
      referenceId: compra.id,
    },
    orderBy: { createdAt: "desc" },
    select: { type: true, amount: true, paymentMethod: true, date: true },
  });

  return (
    <section className="flex flex-col gap-6">
      <div>
        <Link
          href="/app/compras"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a compras
        </Link>
        <h1 className="mt-2 text-xl font-bold">
          {compra.supplier ? (
            <Link href={`/app/proveedores/${compra.supplier.id}`} className="underline-offset-4 hover:underline">
              {compra.supplierName}
            </Link>
          ) : (
            compra.supplierName
          )}
          {compra.status === "ANULADA" && (
            <span className="ml-2 text-sm font-medium text-destructive">(anulada)</span>
          )}
        </h1>
        <p className="text-sm text-muted-foreground">
          {formatearFecha(compra.date, bazar.timezone)} · registrada por {compra.createdBy.name}
          {compra.notes ? ` · ${compra.notes}` : ""}
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {compra.items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-medium">{item.productName}</span>
              <span className="block text-xs text-muted-foreground">
                {formatearCantidad(item.quantity)} × {formatearMoneda(item.unitCost, bazar.currency)}
              </span>
            </span>
            <span className="font-semibold">{formatearMoneda(item.subtotal, bazar.currency)}</span>
          </li>
        ))}
      </ul>

      <dl className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
        <div className="flex justify-between text-base font-bold">
          <dt>Total</dt>
          <dd>{formatearMoneda(compra.total, bazar.currency)}</dd>
        </div>
        {egreso && (
          <p className="pt-1 text-muted-foreground">
            {egreso.type === "EGRESO" ? "Egreso de caja" : "Reverso en caja"} ·{" "}
            {formatearMoneda(egreso.amount, bazar.currency)}
            {egreso.paymentMethod ? ` · ${egreso.paymentMethod}` : ""} ·{" "}
            {formatearFecha(egreso.date, bazar.timezone, true)}
          </p>
        )}
      </dl>

      {esAdmin && compra.status === "REGISTRADA" && (
        <div className="rounded-lg border border-destructive/30 p-4">
          <h2 className="mb-1 font-semibold">Anular compra</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Retira el stock ingresado y revierte el egreso de caja. Si parte de la
            mercadería ya se vendió, la anulación se rechaza.
          </p>
          <AnularCompraForm compraId={compra.id} />
        </div>
      )}
    </section>
  );
}
