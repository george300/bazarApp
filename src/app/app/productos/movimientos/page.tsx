import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar } from "@/lib/tenant";
import { formatearCantidad, formatearFecha } from "@/lib/format";

const ETIQUETA_TIPO: Record<string, string> = {
  ENTRADA: "Entrada",
  SALIDA: "Salida",
  AJUSTE: "Ajuste",
};

// Log global de movimientos de inventario DEL bazar de la sesión.
// Filtro opcional por tipo vía ?tipo=ENTRADA|SALIDA|AJUSTE.
export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: { tipo?: string };
}) {
  const { bazar } = await getCurrentBazar();
  const tipoValido =
    searchParams.tipo === "ENTRADA" ||
    searchParams.tipo === "SALIDA" ||
    searchParams.tipo === "AJUSTE"
      ? searchParams.tipo
      : undefined;

  const movimientos = await prisma.stockMovement.findMany({
    where: {
      bazarId: bazar.id, // aislamiento: solo movimientos de este bazar
      ...(tipoValido ? { type: tipoValido } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      product: { select: { name: true, sku: true } },
      user: { select: { name: true } },
    },
  });

  const claseFiltro =
    "flex h-10 rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Link
          href="/app/productos"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a productos
        </Link>
        <h1 className="mt-2 text-xl font-bold">Movimientos de inventario</h1>
        <p className="text-sm text-muted-foreground">
          {bazar.name} · últimos {movimientos.length}
        </p>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <select name="tipo" defaultValue={tipoValido ?? ""} className={claseFiltro}>
          <option value="">Todos los tipos</option>
          <option value="ENTRADA">Entradas</option>
          <option value="SALIDA">Salidas</option>
          <option value="AJUSTE">Ajustes</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
        >
          Filtrar
        </button>
      </form>

      {movimientos.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          Sin movimientos para este filtro.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {movimientos.map((m) => (
            <li key={m.id} className="rounded-lg border px-3 py-2 text-sm">
              <p className="font-medium">
                {ETIQUETA_TIPO[m.type] ?? m.type} · {m.product.name}{" "}
                <span className="text-xs font-normal text-muted-foreground">({m.product.sku})</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Cantidad {formatearCantidad(m.quantity)} · {formatearCantidad(m.previousStock)} →{" "}
                {formatearCantidad(m.newStock)}
                {m.reason ? ` · ${m.reason}` : ""} · {m.user.name} ·{" "}
                {formatearFecha(m.createdAt, bazar.timezone, true)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
