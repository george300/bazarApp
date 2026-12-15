import { prisma } from "@/lib/prisma";
import { CATEGORIAS_SEMILLA } from "@/lib/caja";

/**
 * Categorías semilla de caja por bazar (se crean una sola vez, perezoso:
 * al primer uso de la caja en ese bazar).
 */
export async function asegurarCategoriasSemilla(bazarId: string): Promise<void> {
  const existentes = await prisma.cashCategory.count({
    where: { bazarId },
  });
  if (existentes > 0) return;

  await prisma.cashCategory.createMany({
    data: CATEGORIAS_SEMILLA.map((c) => ({
      bazarId,
      name: c.name,
      type: c.type,
    })),
    skipDuplicates: true,
  });
}
