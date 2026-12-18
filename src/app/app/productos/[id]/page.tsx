import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { esStockBajo } from "@/lib/inventario";
import { formatearCantidad, formatearFecha, formatearMoneda } from "@/lib/format";
import { ProductoForm } from "../producto-form";
import { AjusteInventarioForm } from "../ajuste-inventario-form";
import { ProductoActivoForm } from "../producto-activo-form";

const ETIQUETA_TIPO: Record<string, string> = {
  ENTRADA: "Entrada",
  SALIDA: "Salida",
  AJUSTE: "Ajuste",
};

// Detalle de producto: SIEMPRE se busca con { id, bazarId } de la sesión.
// Si el producto es de otro bazar, notFound() (sin confirmar su existencia).
export default async function ProductoDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";

  const producto = await prisma.product.findFirst({
    where: { id: params.id, bazarId: bazar.id },
    include: {
      stockMovements: {
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { user: { select: { name: true } } },
      },
    },
  });
  if (!producto) notFound();

  const [categorias] = await Promise.all([
    prisma.product.findMany({
      where: { bazarId: bazar.id },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);

  const bajo = producto.isActive && esStockBajo(producto.stock, producto.minStock);

  return (
    <section className="flex flex-col gap-8">
      <div>
        <Link
          href="/app/productos"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a productos
        </Link>
        <div className="mt-3 flex items-start gap-3">
          {producto.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={producto.imageUrl} alt="" referrerPolicy="no-referrer" className="h-20 w-20 rounded-lg object-cover" />
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold">{producto.name}</h1>
            <p className="text-sm text-muted-foreground">
              {producto.sku}
              {producto.barcode ? ` · ${producto.barcode}` : ""} · {producto.category}
              {!producto.isActive ? " · inactivo" : ""}
            </p>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Stock actual</dt>
          <dd className={`font-semibold ${bajo ? "text-destructive" : ""}`}>
            {formatearCantidad(producto.stock)} {producto.unit}
            {bajo ? " · bajo" : ""}
          </dd>
        </div>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Stock mínimo</dt>
          <dd className="font-semibold">{formatearCantidad(producto.minStock)}</dd>
        </div>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Precio de compra</dt>
          <dd className="font-semibold">{formatearMoneda(producto.purchasePrice, bazar.currency)}</dd>
        </div>
        <div className="rounded-lg border p-3">
          <dt className="text-muted-foreground">Precio de venta</dt>
          <dd className="font-semibold">{formatearMoneda(producto.salePrice, bazar.currency)}</dd>
        </div>
      </dl>

      {producto.description && (
        <p className="text-sm text-muted-foreground">{producto.description}</p>
      )}

      {esAdmin && (
        <>
          <div className="rounded-lg border p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">Ajuste de inventario</h2>
              <ProductoActivoForm productoId={producto.id} activo={producto.isActive} />
            </div>
            <AjusteInventarioForm productoId={producto.id} />
          </div>

          <div>
            <h2 className="mb-3 font-semibold">Editar producto</h2>
            <ProductoForm
              modo="editar"
              productoId={producto.id}
              categorias={categorias.map((c) => c.category)}
              valores={{
                name: producto.name,
                sku: producto.sku,
                barcode: producto.barcode ?? "",
                category: producto.category,
                description: producto.description ?? "",
                purchasePrice: producto.purchasePrice.toString(),
                salePrice: producto.salePrice.toString(),
                stock: producto.stock.toString(),
                minStock: producto.minStock.toString(),
                unit: producto.unit,
                imageUrl: producto.imageUrl ?? "",
              }}
            />
          </div>
        </>
      )}

      <div>
        <h2 className="mb-3 font-semibold">Movimientos recientes</h2>
        {producto.stockMovements.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay movimientos.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {producto.stockMovements.map((m) => (
              <li key={m.id} className="rounded-lg border px-3 py-2 text-sm">
                <p className="font-medium">
                  {ETIQUETA_TIPO[m.type] ?? m.type} · {formatearCantidad(m.quantity)} —{" "}
                  {formatearCantidad(m.previousStock)} → {formatearCantidad(m.newStock)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {m.reason ? `${m.reason} · ` : ""}
                  {m.user.name} · {formatearFecha(m.createdAt, bazar.timezone, true)}
                </p>
              </li>
            ))}
          </ul>
        )}
        <Link
          href="/app/productos/movimientos"
          className="mt-2 inline-block text-sm underline underline-offset-4"
        >
          Ver todos los movimientos del bazar →
        </Link>
      </div>
    </section>
  );
}
