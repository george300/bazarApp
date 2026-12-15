import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import {
  NOMBRE_CONSUMIDOR_FINAL,
  calcularSaldoCliente,
} from "@/lib/clientes-saldo";
import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Consumidor final del bazar (cliente por defecto): existe uno solo por bazar,
 * con límite de crédito 0 (no puede comprar fiado). Se crea la primera vez
 * que se lo necesita (POS) y se reutiliza siempre.
 */
export async function obtenerOCrearConsumidorFinal(
  bazarId: string,
  db: Pick<PrismaClient, "customer"> | Pick<Prisma.TransactionClient, "customer"> = prisma,
) {
  const existente = await db.customer.findFirst({
    where: {
      bazarId,
      name: { equals: NOMBRE_CONSUMIDOR_FINAL, mode: "insensitive" },
    },
    select: { id: true, name: true },
  });
  if (existente) return existente;

  return db.customer.create({
    data: {
      bazarId,
      name: NOMBRE_CONSUMIDOR_FINAL,
      creditLimit: new Decimal(0),
      notes: "Cliente por defecto para ventas sin cliente identificado",
    },
    select: { id: true, name: true },
  });
}

/**
 * Saldos de cuenta corriente (fiado) siempre SEGÚN el bazarId recibido:
 * el caller lo obtiene de la sesión (getCurrentBazar), nunca del cliente.
 */
export async function obtenerMapaSaldos(
  bazarId: string,
  clienteIds: string[],
): Promise<Map<string, Decimal>> {
  const mapa = new Map<string, Decimal>();
  if (clienteIds.length === 0) return mapa;

  const filas = await prisma.customerLedgerEntry.groupBy({
    by: ["customerId", "type"],
    where: { bazarId, customerId: { in: clienteIds } },
    _sum: { amount: true },
  });

  const porCliente = new Map<string, { type: (typeof filas)[number]["type"]; amount: Decimal }[]>();
  for (const fila of filas) {
    const lista = porCliente.get(fila.customerId) ?? [];
    lista.push({ type: fila.type, amount: fila._sum.amount ?? new Decimal(0) });
    porCliente.set(fila.customerId, lista);
  }

  for (const id of clienteIds) {
    mapa.set(id, calcularSaldoCliente(porCliente.get(id) ?? []));
  }
  return mapa;
}
