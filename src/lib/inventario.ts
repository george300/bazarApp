import { Decimal } from "@prisma/client/runtime/library";
import type { StockMovementType } from "@prisma/client";

/**
 * Lógica pura de stock (testeable sin DB).
 * - ENTRADA: suma `cantidad`.
 * - SALIDA: resta `cantidad` (nunca deja stock negativo).
 * - AJUSTE: `cantidad` es el stock contado nuevo (reemplaza al actual).
 */
export function calcularNuevoStock(
  stockActual: Decimal | number | string,
  tipo: StockMovementType,
  cantidad: Decimal | number | string,
): Decimal {
  const actual = new Decimal(stockActual);
  const cant = new Decimal(cantidad);

  switch (tipo) {
    case "ENTRADA":
      return actual.plus(cant);
    case "SALIDA":
      if (cant.greaterThan(actual)) {
        throw new Error("Stock insuficiente para esa salida.");
      }
      return actual.minus(cant);
    case "AJUSTE":
      return cant;
  }
}

/**
 * Cantidad que queda registrada en el StockMovement (siempre positiva):
 * para AJUSTE es el tamaño absoluto de la corrección; el detalle fino
 * (antes/después) queda en previousStock/newStock.
 */
export function cantidadDelMovimiento(
  stockActual: Decimal | number | string,
  tipo: StockMovementType,
  cantidad: Decimal | number | string,
  stockNuevo: Decimal | number | string,
): Decimal {
  void tipo;
  return new Decimal(stockNuevo).minus(new Decimal(stockActual)).abs();
}

/** Alerta de stock bajo: stock <= stock mínimo. */
export function esStockBajo(
  stock: Decimal | number | string,
  stockMinimo: Decimal | number | string,
): boolean {
  return new Decimal(stock).lessThanOrEqualTo(new Decimal(stockMinimo));
}
