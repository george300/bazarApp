import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireBazarRole, SinPermisoError } from "@/lib/tenant";
import { ProductoForm } from "../producto-form";

// Alta de producto: solo ADMIN_BAZAR (la action lo vuelve a exigir).
export default async function NuevoProductoPage() {
  let bazar;
  try {
    ({ bazar } = await requireBazarRole(["ADMIN_BAZAR"]));
  } catch (e) {
    if (e instanceof SinPermisoError) redirect("/app/productos");
    throw e;
  }

  const categorias = await prisma.product.findMany({
    where: { bazarId: bazar.id },
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });

  return (
    <section className="flex flex-col gap-5">
      <div>
        <Link
          href="/app/productos"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a productos
        </Link>
        <h1 className="mt-2 text-xl font-bold">Nuevo producto</h1>
        <p className="text-sm text-muted-foreground">{bazar.name}</p>
      </div>
      <ProductoForm
        modo="crear"
        categorias={categorias.map((c) => c.category)}
        valores={{
          name: "",
          sku: "",
          barcode: "",
          category: "General",
          description: "",
          purchasePrice: "",
          salePrice: "",
          stock: "0",
          minStock: "0",
          unit: "unidad",
          imageUrl: "",
        }}
      />
    </section>
  );
}
