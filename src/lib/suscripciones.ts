import { sumarDiasISO } from "./caja";

/**
 * Lógica pura de suscripciones/abonos por bazar.
 * - Cada abono compra días de acceso (15, 30 o los que se carguen);
 *   la cuota/días de referencia son configurables por bazar.
 * - subscriptionPaidThrough = último día cubierto (inclusive, la caducidad).
 * - Hay acceso si la cobertura alcanza hoy o si sigue la prueba (trial).
 */

export type EstadoSuscripcion = "VIGENTE" | "POR_VENCER" | "EN_PRUEBA" | "VENCIDA";

/** Normaliza una fecha de negocio (@db.Date o ISO) a AAAA-MM-DD. */
export function aFechaISO(valor: Date | string | null | undefined): string | null {
  if (!valor) return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return valor.slice(0, 10);
}

/** Suma meses a una fecha ISO, clampeando el día al último del mes destino. */
export function sumarMesesISO(fechaISO: string, meses: number): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const totalMeses = anio * 12 + (mes - 1) + meses;
  const nuevoAnio = Math.floor(totalMeses / 12);
  const nuevoMes = (totalMeses % 12) + 1;
  const ultimoDia = new Date(Date.UTC(nuevoAnio, nuevoMes, 0)).getUTCDate();
  const diaFinal = Math.min(dia, ultimoDia);
  const mm = String(nuevoMes).padStart(2, "0");
  const dd = String(diaFinal).padStart(2, "0");
  return `${nuevoAnio}-${mm}-${dd}`;
}

function diferenciaDias(desdeISO: string, hastaISO: string): number {
  const [a1, m1, d1] = desdeISO.split("-").map(Number);
  const [a2, m2, d2] = hastaISO.split("-").map(Number);
  const ms =
    Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1);
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

export interface ResultadoAplicarAbonoDias {
  paidThroughISO: string | null;
  diasCubiertos: number;
}

/**
 * Aplica un abono por DÍAS (15, 30 o cualquier cantidad):
 * la cobertura arranca el día del pago —o el día siguiente a la cobertura
 * anterior si todavía está vigente (prepago)— y vence `dias` días después.
 * Si la cobertura anterior ya venció, no se regalan los días del hueco.
 */
export function aplicarAbonoDias(params: {
  paidThroughISO: string | null;
  fechaPagoISO: string;
  dias: number;
}): ResultadoAplicarAbonoDias {
  const dias = Math.trunc(params.dias);
  if (!Number.isFinite(dias) || dias <= 0) {
    return { paidThroughISO: params.paidThroughISO, diasCubiertos: 0 };
  }

  const inicio =
    params.paidThroughISO && params.paidThroughISO >= params.fechaPagoISO
      ? sumarDiasISO(params.paidThroughISO, 1)
      : params.fechaPagoISO;

  return {
    paidThroughISO: sumarDiasISO(inicio, dias - 1),
    diasCubiertos: dias,
  };
}

export interface DatosSuscripcion {
  subscriptionPaidThrough?: Date | string | null | undefined;
  paidThrough?: Date | string | null | undefined;
  trialEndsAt?: Date | string | null | undefined;
}

export function estadoSuscripcion(
  datos: DatosSuscripcion,
  hoyISO: string,
  ahora: Date = new Date(),
): { estado: EstadoSuscripcion; diasRestantes: number | null } {
  const paidThroughISO = aFechaISO(datos.subscriptionPaidThrough ?? datos.paidThrough);
  if (paidThroughISO && paidThroughISO >= hoyISO) {
    const dias = diferenciaDias(hoyISO, paidThroughISO);
    return { estado: dias <= 5 ? "POR_VENCER" : "VIGENTE", diasRestantes: dias };
  }

  if (datos.trialEndsAt) {
    const trial = datos.trialEndsAt instanceof Date
      ? datos.trialEndsAt
      : new Date(datos.trialEndsAt);
    if (trial.getTime() > ahora.getTime()) {
      const dias = Math.ceil((trial.getTime() - ahora.getTime()) / (24 * 60 * 60 * 1000));
      return { estado: "EN_PRUEBA", diasRestantes: dias };
    }
  }

  return { estado: "VENCIDA", diasRestantes: null };
}

export function tieneAccesoPorSuscripcion(
  datos: DatosSuscripcion,
  hoyISO: string,
  ahora: Date = new Date(),
): boolean {
  return estadoSuscripcion(datos, hoyISO, ahora).estado !== "VENCIDA";
}
