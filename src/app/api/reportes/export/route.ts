import { NextResponse } from "next/server";
import { getCurrentBazar } from "@/lib/tenant";
import { inicioDiaEnZona, rangoDiaEnZona } from "@/lib/caja";
import { obtenerHistorialEconomico, type TipoHistorial } from "@/server/services/reportes.service";
import { escaparCampoCSV, montoParaCSV } from "@/lib/reportes";
import { formatearFecha } from "@/lib/format";

export const dynamic = "force-dynamic";

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIPOS_VALIDOS: TipoHistorial[] = ["TODOS", "VENTA", "COMPRA", "CAJA", "BANCO", "FIADO_PAGO"];

/**
 * Exportación CSV del historial económico (se abre en Excel).
 * Siempre filtrado por el bazarId de la sesión: nadie exporta datos ajenos.
 * Uso: GET /api/reportes/export?desde=AAAA-MM-DD&hasta=AAAA-MM-DD&tipo=VENTA&usuarioId=
 */
export async function GET(request: Request) {
  const ctx = await getCurrentBazar().catch(() => null);
  if (!ctx) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  const { bazar } = ctx;

  const params = new URL(request.url).searchParams;
  const desdeParam = params.get("desde") ?? "";
  const hastaParam = params.get("hasta") ?? "";
  const tipoParam = (params.get("tipo") ?? "TODOS") as TipoHistorial;
  const usuarioId = params.get("usuarioId") || undefined;

  const desde = FECHA_RE.test(desdeParam)
    ? inicioDiaEnZona(desdeParam, bazar.timezone)
    : inicioDiaEnZona("1970-01-01", bazar.timezone);
  const hasta = FECHA_RE.test(hastaParam)
    ? rangoDiaEnZona(hastaParam, bazar.timezone).hasta
    : new Date();

  const historial = await obtenerHistorialEconomico(bazar.id, {
    desde,
    hasta,
    usuarioId,
    tipo: TIPOS_VALIDOS.includes(tipoParam) ? tipoParam : "TODOS",
  });

  const encabezado = "Fecha;Tipo;Detalle;Usuario;Monto;Moneda";
  const lineas = historial.map((e) =>
    [
      formatearFecha(e.fecha, bazar.timezone, true),
      e.etiqueta,
      e.detalle,
      e.usuario,
      montoParaCSV(e.monto),
      bazar.currency,
    ]
      .map((campo) => escaparCampoCSV(campo))
      .join(";"),
  );

  const csv = "﻿" + [encabezado, ...lineas].join("\r\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="reporte-' +
        (FECHA_RE.test(desdeParam) ? desdeParam : "historico") +
        ".csv\"",
    },
  });
}
