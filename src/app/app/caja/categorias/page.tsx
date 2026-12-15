import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { asegurarCategoriasSemilla } from "@/server/services/caja.service";
import { CategoriaActivaForm, CategoriaForm } from "../categoria-forms";

// Categorías configurables de caja DEL bazar (ingresos y egresos manuales).
export default async function CategoriasCajaPage() {
  const { bazar, user } = await getCurrentBazar();
  const esAdmin = user.role === "ADMIN_BAZAR";
  await asegurarCategoriasSemilla(bazar.id);

  const categorias = await prisma.cashCategory.findMany({
    where: { bazarId: bazar.id },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });

  const renderGrupo = (titulo: string, tipo: "INGRESO" | "EGRESO") => (
    <div>
      <h2 className="mb-2 font-semibold">{titulo}</h2>
      <ul className="flex flex-col gap-2">
        {categorias
          .filter((c) => c.type === tipo)
          .map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
            >
              <span>
                <span className="font-medium">{c.name}</span>
                {!c.isActive && (
                  <span className="ml-2 text-xs text-muted-foreground">(desactivada)</span>
                )}
              </span>
              {esAdmin && <CategoriaActivaForm categoriaId={c.id} activa={c.isActive} />}
            </li>
          ))}
      </ul>
    </div>
  );

  return (
    <section className="flex flex-col gap-6">
      <div>
        <Link href="/app/caja" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Volver a caja
        </Link>
        <h1 className="mt-2 text-xl font-bold">Categorías de caja</h1>
        <p className="text-sm text-muted-foreground">
          {bazar.name} · las categorías del sistema (ventas, compras, fiado) no se editan acá.
        </p>
      </div>

      {esAdmin && (
        <div className="rounded-lg border p-4">
          <h2 className="mb-3 font-semibold">Nueva categoría</h2>
          <CategoriaForm />
        </div>
      )}

      {renderGrupo("Ingresos", "INGRESO")}
      {renderGrupo("Egresos", "EGRESO")}
    </section>
  );
}
