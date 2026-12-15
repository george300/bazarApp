import { Decimal } from "@prisma/client/runtime/library";
import type { LedgerEntryType } from "@prisma/client";

// Cliente por defecto de las ventas sin cliente identificado.
export const NOMBRE_CONSUMIDOR_FINAL = "CONSUMIDOR FINAL";

export function esConsumidorFinal(nombre: string | null | undefined): boolean {
  return (nombre ?? "").trim().toUpperCase() === NOMBRE_CONSUMIDOR_FINAL;
}

// Entrada mínima del libro de cuenta corriente para calcular el saldo.
export interface EntradaSaldo {
  type: LedgerEntryType;
  amount: Decimal | number | string;
}

/**
 * Saldo de un cliente (cuenta corriente / fiado):
 * debe = CARGO_FIADO, a favor = PAGO_FIADO y ANULACION_FIADO.
 * Siempre se calcula desde el ledger, nunca es un campo mutable.
 */
export function calcularSaldoCliente(entradas: EntradaSaldo[]): Decimal {
  return entradas.reduce((saldo, entrada) => {
    const monto = new Decimal(entrada.amount);
    switch (entrada.type) {
      case "CARGO_FIADO":
        return saldo.plus(monto);
      case "PAGO_FIADO":
      case "ANULACION_FIADO":
        return saldo.minus(monto);
      default:
        return saldo;
    }
  }, new Decimal(0));
}
