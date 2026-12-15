import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { ProveedorForm } from "../proveedor-form";
import { ProveedorActivoForm } from "../proveedor-activo-form";

// Detalle de proveedor: SIEMPRE con { id, bazarId } de la sesión.
export default async function ProveedorDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";

  const proveedor = await prisma.supplier.findFirst({
    where: { id: params.id, bazarId: bazar.id },
    include: {
      purchases: {
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 20,
        select: {
          id: true,
          date: true,
          status: true,
          total: true,
          _count: { select: { items: true } },
        },
      },
      _count: { select: { purchases: true } },
    },
  });
  if (!proveedor) notFound();

  const gasto = await prisma.purchase.aggregate({
    where: { bazarId: bazar.id, supplierId: proveedor.id, status: "REGISTRADA" },
    _sum: { total: true },
  });

  return (
    <section className="flex flex-col gap-8">
      <div>
        <Link
          href="/app/proveedores"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a proveedores
        </Link>
        <h1 className="mt-2 text-xl font-bold">
          {proveedor.name}
          {!proveedor.isActive && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">(inactivo)</span>
          )}
        </h1>
        <p className="text-sm text-muted-foreground">
          {[proveedor.phone, proveedor.email, proveedor.address].filter(Boolean).join(" · ") ||
            "sin datos de contacto"}
        </p>
        {proveedor.notes && (
          <p className="mt-1 text-sm text-muted-foreground">{proveedor.notes}</p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Compras registradas</dt>
          <dd className="font-semibold">{proveedor._count.purchases}</dd>
        </div>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Total comprado</dt>
          <dd className="font-semibold">
            {gasto._sum.total ? formatearMoneda(gasto._sum.total, bazar.currency) : "—"}
          </dd>
        </div>
      </dl>

      {esAdmin && (
        <div className="rounded-lg border p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Datos del proveedor</h2>
            <ProveedorActivoForm proveedorId={proveedor.id} activo={proveedor.isActive} />
          </div>
          <ProveedorForm
            modo="editar"
            proveedorId={proveedor.id}
            valores={{
              name: proveedor.name,
              phone: proveedor.phone ?? "",
              email: proveedor.email ?? "",
              address: proveedor.address ?? "",
              notes: proveedor.notes ?? "",
            }}
          />
        </div>
      )}

      <div>
        <h2 className="mb-3 font-semibold">Compras recientes</h2>
        {proveedor.purchases.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay compras a este proveedor.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {proveedor.purchases.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/app/compras/${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm hover:bg-accent/50"
                >
                  <span>
                    {formatearFecha(c.date, bazar.timezone)} · {c._count.items} ítem
                    {c._count.items === 1 ? "" : "s"}
                    {c.status === "ANULADA" ? " (anulada)" : ""}
                  </span>
                  <span className="font-semibold">{formatearMoneda(c.total, bazar.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
