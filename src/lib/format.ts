import type { Decimal } from "@prisma/client/runtime/library";

// Formato de dinero según la moneda configurada en el bazar.
export function formatearMoneda(
  monto: Decimal | number | string,
  moneda: string,
): string {
  const valor = Number(monto);
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: moneda,
      maximumFractionDigits: 2,
    }).format(valor);
  } catch {
    return `${valor.toFixed(2)} ${moneda}`;
  }
}

// Cantidad de stock/unidad: sin ceros de más (2.500 -> "2.5").
export function formatearCantidad(monto: Decimal | number | string): string {
  const texto = String(monto);
  if (!texto.includes(".")) return texto;
  return texto.replace(/\.?0+$/, "");
}

// Fecha/hora en español y en la zona horaria del bazar.
export function formatearFecha(
  fecha: Date | string,
  timezone: string,
  conHora = false,
): string {
  const f = fecha instanceof Date ? fecha : new Date(fecha);
  return new Intl.DateTimeFormat("es-AR", {
    ...(conHora
      ? { dateStyle: "medium" as const, timeStyle: "short" as const }
      : { dateStyle: "medium" as const }),
    timeZone: timezone,
  }).format(f);
}
