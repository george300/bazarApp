import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireBazarRole, SinPermisoError } from "@/lib/tenant";
import { CompraForm } from "../compra-form";

// Alta de compra: solo ADMIN_BAZAR (la action lo vuelve a exigir).
export default async function NuevaCompraPage() {
  let bazar;
  try {
    ({ bazar } = await requireBazarRole(["ADMIN_BAZAR"]));
  } catch (e) {
    if (e instanceof SinPermisoError) redirect("/app/compras");
    throw e;
  }

  const [proveedores, productos] = await Promise.all([
    prisma.supplier.findMany({
      where: { bazarId: bazar.id, isActive: true },
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true },
    }),
    prisma.product.findMany({
      where: { bazarId: bazar.id, isActive: true },
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true, sku: true, stock: true },
    }),
  ]);

  return (
    <section className="flex flex-col gap-5">
      <div>
        <Link
          href="/app/compras"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a compras
        </Link>
        <h1 className="mt-2 text-xl font-bold">Nueva compra</h1>
        <p className="text-sm text-muted-foreground">
          {bazar.name} · al confirmar sube el stock y sale el egreso de caja.
        </p>
      </div>
      <CompraForm
        moneda={bazar.currency}
        proveedores={proveedores}
        productos={productos.map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          stock: p.stock.toString(),
        }))}
      />
    </section>
  );
}
