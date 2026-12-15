"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PuntoSerieVentas } from "@/lib/reportes";
import { formatearMoneda } from "@/lib/format";

/** Gráfico de barras de ventas diarias (mobile-first, altura fija). */
export function VentasChart({
  datos,
  moneda,
}: {
  datos: PuntoSerieVentas[];
  moneda: string;
}) {
  const conMontos = datos.map((d) => ({ ...d, montoNum: Number(d.monto) }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={conMontos} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="etiqueta" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={56}
            tickFormatter={(v: number) => formatearMoneda(v, moneda)}
          />
          <Tooltip
            formatter={(value: number) => [formatearMoneda(value, moneda), "Ventas"]}
            labelFormatter={(_label, payload) =>
              payload?.[0]?.payload?.fecha
                ? `Día ${payload[0].payload.fecha}`
                : ""
            }
          />
          <Bar dataKey="montoNum" name="Ventas" fill="currentColor" className="text-primary" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
