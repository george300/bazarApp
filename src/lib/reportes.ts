import { Decimal } from "@prisma/client/runtime/library";
import { fechaEnZona, sumarDiasISO } from "./caja";

// ---------- Serie diaria de ventas (para el gráfico) ----------

export interface VentaParaSerie {
  createdAt: Date | string;
  total: Decimal | number | string;
  status: string;
}

export interface PuntoSerieVentas {
  fecha: string; // AAAA-MM-DD en la zona del bazar
  etiqueta: string; // DD-MM para el eje
  monto: string;
  cantidad: number;
}

/**
 * Totales por día de ventas COMPLETADAS en la zona del bazar,
 * rellenando con 0 los días sin ventas (últimos `dias` días desde `hoyISO`).
 */
export function serieVentasDiarias(
  ventas: VentaParaSerie[],
  timezone: string,
  dias: number,
  hoyISO: string,
): PuntoSerieVentas[] {
  const porDia = new Map<string, { monto: Decimal; cantidad: number }>();

  for (const venta of ventas) {
    if (venta.status !== "COMPLETADA") continue;
    const dia = fechaEnZona(venta.createdAt, timezone);
    const actual = porDia.get(dia) ?? { monto: new Decimal(0), cantidad: 0 };
    actual.monto = actual.monto.plus(new Decimal(venta.total));
    actual.cantidad += 1;
    porDia.set(dia, actual);
  }

  const serie: PuntoSerieVentas[] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const fecha = sumarDiasISO(hoyISO, -i);
    const datos = porDia.get(fecha);
    serie.push({
      fecha,
      etiqueta: fecha.slice(8, 10) + "-" + fecha.slice(5, 7),
      monto: (datos?.monto ?? new Decimal(0)).toString(),
      cantidad: datos?.cantidad ?? 0,
    });
  }
  return serie;
}

// ---------- CSV (para Excel en español: separador ;) ----------

/** Escapa un campo CSV con separador `;` (comillas si contiene ;, " o saltos). */
export function escaparCampoCSV(valor: string): string {
  if (/[;"\n\r]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

/** Monto para CSV: decimal con coma (formato es-AR para Excel). */
export function montoParaCSV(monto: Decimal | number | string): string {
  return new Decimal(monto).toFixed(2).replace(".", ",");
}
