import { Decimal } from "@prisma/client/runtime/library";
import type { CashMovementType, PaymentMethod } from "@prisma/client";

/**
 * Lógica pura de caja/banco (testeable sin DB).
 * Las fechas "de negocio" se interpretan en la zona horaria DEL BAZAR.
 */

// ---------- Fechas por zona horaria ----------

interface PartesFecha {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function partesEnZona(timezone: string, instante: Date): PartesFecha {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instante);
  const obtener = (tipo: string) =>
    Number(partes.find((p) => p.type === tipo)?.value ?? 0);
  return {
    year: obtener("year"),
    month: obtener("month"),
    day: obtener("day"),
    hour: obtener("hour") % 24,
    minute: obtener("minute"),
    second: obtener("second"),
  };
}

function offsetMsEnZona(timezone: string, instante: Date): number {
  const p = partesEnZona(timezone, instante);
  const comoUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return comoUtc - Math.floor(instante.getTime() / 1000) * 1000;
}

/** Instante UTC de la medianoche local de `fechaISO` (AAAA-MM-DD) en la zona del bazar. */
export function inicioDiaEnZona(fechaISO: string, timezone: string): Date {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const utcBase = Date.UTC(anio, mes - 1, dia);
  let inicio = utcBase - offsetMsEnZona(timezone, new Date(utcBase));
  const offset2 = offsetMsEnZona(timezone, new Date(inicio));
  if (utcBase - offset2 !== inicio) {
    inicio = utcBase - offset2;
  }
  return new Date(inicio);
}

function sumarUnDia(fechaISO: string): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const siguiente = new Date(Date.UTC(anio, mes - 1, dia + 1));
  const a = siguiente.getUTCFullYear();
  const m = String(siguiente.getUTCMonth() + 1).padStart(2, "0");
  const d = String(siguiente.getUTCDate()).padStart(2, "0");
  return `${a}-${m}-${d}`;
}

/** Rango [desde, hasta) de un día completo en la zona del bazar. */
export function rangoDiaEnZona(
  fechaISO: string,
  timezone: string,
): { desde: Date; hasta: Date } {
  return {
    desde: inicioDiaEnZona(fechaISO, timezone),
    hasta: inicioDiaEnZona(sumarUnDia(fechaISO), timezone),
  };
}

/** Rango [desde, hasta) de un mes (AAAA-MM) en la zona del bazar. */
export function rangoMesEnZona(
  anioMes: string,
  timezone: string,
): { desde: Date; hasta: Date } {
  const [anio, mes] = anioMes.split("-").map(Number);
  const desdeISO = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const anioSig = mes === 12 ? anio + 1 : anio;
  const mesSig = mes === 12 ? 1 : mes + 1;
  const hastaISO = `${anioSig}-${String(mesSig).padStart(2, "0")}-01`;
  return {
    desde: inicioDiaEnZona(desdeISO, timezone),
    hasta: inicioDiaEnZona(hastaISO, timezone),
  };
}

/** Fecha (AAAA-MM-DD) de un instante en la zona horaria indicada. */
export function fechaEnZona(instante: Date | string, timezone: string): string {
  const fecha = instante instanceof Date ? instante : new Date(instante);
  const p = partesEnZona(timezone, fecha);
  const m = String(p.month).padStart(2, "0");
  const d = String(p.day).padStart(2, "0");
  return `${p.year}-${m}-${d}`;
}

/** Fecha de hoy (AAAA-MM-DD) en la zona horaria del bazar. */
export function fechaHoyEnZona(timezone: string): string {
  return fechaEnZona(new Date(), timezone);
}

/** Suma días a una fecha AAAA-MM-DD (para rangos de reportes). */
export function sumarDiasISO(fechaISO: string, dias: number): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const resultado = new Date(Date.UTC(anio, mes - 1, dia + dias));
  const a = resultado.getUTCFullYear();
  const m = String(resultado.getUTCMonth() + 1).padStart(2, "0");
  const d = String(resultado.getUTCDate()).padStart(2, "0");
  return `${a}-${m}-${d}`;
}

// ---------- Caja: resumen del cierre diario ----------

export interface MovimientoResumen {
  type: CashMovementType;
  amount: Decimal | number | string;
  referenceType: string | null;
}

export interface ResumenCierre {
  ventasEfectivoNeto: Decimal;
  otrosIngresos: Decimal;
  gastos: Decimal;
  efectivoEsperado: Decimal;
}

/**
 * Totales de efectivo del día para el cierre:
 * - ventas netas: ingresos por VENTA menos anulaciones (egresos ANULACION_VENTA);
 * - otros ingresos: resto de los INGRESO efectivo (cobros de fiado, manuales…);
 * - gastos: egresos efectivo que no sean la reversión de una venta.
 */
export function resumirMovimientosDia(
  movimientos: MovimientoResumen[],
  saldoInicial: Decimal | number | string,
): ResumenCierre {
  let ventas = new Decimal(0);
  let otros = new Decimal(0);
  let gastos = new Decimal(0);

  for (const mov of movimientos) {
    const monto = new Decimal(mov.amount);
    if (mov.referenceType === "VENTA" || mov.referenceType === "ANULACION_VENTA") {
      ventas = mov.type === "INGRESO" ? ventas.plus(monto) : ventas.minus(monto);
    } else if (mov.type === "INGRESO") {
      otros = otros.plus(monto);
    } else {
      gastos = gastos.plus(monto);
    }
  }

  return {
    ventasEfectivoNeto: ventas,
    otrosIngresos: otros,
    gastos,
    efectivoEsperado: new Decimal(saldoInicial).plus(ventas).plus(otros).minus(gastos),
  };
}

/** Saldo en efectivo acumulado: solo movimientos en EFECTIVO (la transferencia no es caja física). */
export function saldoEfectivoAcumulado(
  movimientos: { type: CashMovementType; amount: Decimal | number | string; paymentMethod: PaymentMethod | null }[],
): Decimal {
  return movimientos.reduce((saldo, mov) => {
    if (mov.paymentMethod !== "EFECTIVO") return saldo;
    const monto = new Decimal(mov.amount);
    return mov.type === "INGRESO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));
}

// ---------- Banco del barrio ----------

export interface MovimientoBancoResumen {
  type: "DEPOSITO" | "RETIRO";
  amount: Decimal | number | string;
}

/** Saldo del banco del barrio: depósitos − retiros. */
export function saldoBanco(movimientos: MovimientoBancoResumen[]): Decimal {
  return movimientos.reduce((saldo, mov) => {
    const monto = new Decimal(mov.amount);
    return mov.type === "DEPOSITO" ? saldo.plus(monto) : saldo.minus(monto);
  }, new Decimal(0));
}

// ---------- Categorías ----------

// Nombres que el sistema usa solo (ventas/compras/fiado y sus reversiones):
// no se ofrecen como categoría manual para no duplicar ni confundir el cierre.
export const NOMBRES_CATEGORIAS_SISTEMA = [
  "Ventas",
  "Cobro fiado",
  "Compras",
  "Anulación de venta",
  "Anulación de compra",
] as const;

export function normalizarNombreCategoria(nombre: string): string {
  return nombre.trim().toLowerCase();
}

export function esCategoriaSistema(nombre: string): boolean {
  const normalizado = normalizarNombreCategoria(nombre);
  return NOMBRES_CATEGORIAS_SISTEMA.some(
    (n) => normalizarNombreCategoria(n) === normalizado,
  );
}

export const CATEGORIAS_SEMILLA: { name: string; type: CashMovementType }[] = [
  { name: "Otros ingresos", type: "INGRESO" },
  { name: "Gastos generales", type: "EGRESO" },
  { name: "Pago a proveedor", type: "EGRESO" },
  { name: "Servicios e impuestos", type: "EGRESO" },
  { name: "Depósito al banco", type: "EGRESO" },
  { name: "Otros gastos", type: "EGRESO" },
];
