import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { formatearCantidad } from "@/lib/format";
import type { Decimal } from "@prisma/client/runtime/library";

interface ProductoAlerta {
  id: string;
  name: string;
  sku: string;
  category: string;
  stock: Decimal;
  minStock: Decimal;
  unit: string;
}

// Alertas de stock bajo (stock <= mínimo) SOLO del bazar de la sesión.
// La comparación columna-vs-columna va en SQL parametrizado (filtrado por bazarId).
export default async function AlertasStockPage() {
  const { bazar } = await getCurrentBazar();

  const alertas = await prisma.$queryRaw<ProductoAlerta[]>`
    SELECT "id", "name", "sku", "category", "stock", "minStock", "unit"
    FROM "Product"
    WHERE "bazarId" = ${bazar.id}
      AND "isActive" = true
      AND "stock" <= "minStock"
    ORDER BY "name" ASC
  `;

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Link
          href="/app/productos"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a productos
        </Link>
        <h1 className="mt-2 text-xl font-bold">Stock bajo</h1>
        <p className="text-sm text-muted-foreground">
          {bazar.name} · {alertas.length} producto{alertas.length === 1 ? "" : "s"} en o bajo el mínimo
        </p>
      </div>

      {alertas.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Todo en orden: ningún producto está en o bajo su stock mínimo.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {alertas.map((p) => (
            <li key={p.id}>
              <Link
                href={`/app/productos/${p.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-accent/50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.sku} · {p.category}
                  </span>
                </span>
                <span className="text-right text-sm font-semibold text-destructive">
                  {formatearCantidad(p.stock)} / mín. {formatearCantidad(p.minStock)} {p.unit}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
