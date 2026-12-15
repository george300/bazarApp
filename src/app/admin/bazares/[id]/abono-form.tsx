"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registrarAbono } from "@/server/actions/suscripciones";
import type { ActionResult } from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/** Monto sugerido proporcional: cuota del período para N días. */
function montoSugeridoPara(cuota: string, periodoDias: number, dias: number): string {
  const valor = (Number(cuota) * dias) / Math.max(1, periodoDias);
  return Number.isFinite(valor) ? valor.toFixed(2) : cuota;
}

/**
 * Registro de un abono: compra días de acceso (15, 30 o personalizados)
 * y mueve la caducidad del bazar. El monto sugerido es proporcional a la
 * cuota del período, pero se puede ajustar (descuentos/recargos).
 */
export function AbonoForm({
  bazarId,
  cuota,
  periodoDias,
  moneda,
  fechaHoy,
}: {
  bazarId: string;
  cuota: string;
  periodoDias: number;
  moneda: string;
  fechaHoy: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] =
    useState<ActionResult<{ diasCubiertos: number; paidThroughISO: string | null }> | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  const [diasTexto, setDiasTexto] = useState(String(periodoDias));
  const [monto, setMonto] = useState(cuota);

  function elegirDias(dias: number) {
    setDiasTexto(String(dias));
    setMonto(montoSugeridoPara(cuota, periodoDias, dias));
  }

  function onDiasChange(texto: string) {
    setDiasTexto(texto);
    const diasNuevo = Number(texto);
    if (Number.isFinite(diasNuevo) && diasNuevo > 0) {
      setMonto(montoSugeridoPara(cuota, periodoDias, diasNuevo));
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await registrarAbono(bazarId, formData);
      setResultado(res);
      if (res.ok) {
        formRef.current?.reset();
        setDiasTexto(String(periodoDias));
        setMonto(cuota);
        router.refresh();
      }
    });
  }

  const diasActuales = Number(diasTexto);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
      {resultado && !resultado.ok && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {resultado.error}
        </p>
      )}
      {resultado?.ok && (
        <p className="rounded-md bg-green-600/10 px-3 py-2 text-sm text-green-700">
          Abono registrado: {resultado.data?.diasCubiertos} día(s) de acceso
          {resultado.data?.paidThroughISO
            ? `, habilitado hasta el ${resultado.data.paidThroughISO}.`
            : "."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Días a habilitar:</span>
        {[15, 30, periodoDias].filter((v, i, a) => a.indexOf(v) === i).map((d) => (
          <Button
            key={d}
            type="button"
            size="sm"
            variant={diasActuales === d ? "default" : "outline"}
            onClick={() => elegirDias(d)}
          >
            {d} días
          </Button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="abono-dias" className={claseLabel}>Días de acceso *</label>
          <Input
            id="abono-dias"
            name="dias"
            required
            inputMode="numeric"
            value={diasTexto}
            onChange={(e) => onDiasChange(e.target.value)}
          />
          {errores?.dias?.[0] && <p className="text-sm text-destructive">{errores.dias[0]}</p>}
          <p className="text-xs text-muted-foreground">
            Ej: 15 días = quincena. La caducidad se mueve al día del pago + esos días.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="abono-monto" className={claseLabel}>
            Monto ({moneda}) *
          </label>
          <Input
            id="abono-monto"
            name="monto"
            required
            inputMode="decimal"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
          {errores?.monto?.[0] && <p className="text-sm text-destructive">{errores.monto[0]}</p>}
          <p className="text-xs text-muted-foreground">
            Sugerido: {cuota} por {periodoDias} días (proporcional).
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="abono-metodo" className={claseLabel}>Método</label>
          <select id="abono-metodo" name="metodo" defaultValue="TRANSFERENCIA" className={claseSelect}>
            <option value="TRANSFERENCIA">Transferencia</option>
            <option value="EFECTIVO">Efectivo</option>
            <option value="OTRO">Otro</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="abono-fecha" className={claseLabel}>Fecha del pago</label>
          <Input id="abono-fecha" name="fecha" type="date" required defaultValue={fechaHoy} />
          {errores?.fecha?.[0] && <p className="text-sm text-destructive">{errores.fecha[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="abono-referencia" className={claseLabel}>Comprobante</label>
          <Input id="abono-referencia" name="referencia" placeholder="Nro. de operación (opcional)" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="abono-notas" className={claseLabel}>Notas</label>
          <Input id="abono-notas" name="notas" placeholder="Opcional…" />
        </div>
      </div>

      <div>
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Registrando…" : "Registrar abono"}
        </Button>
      </div>
    </form>
  );
}
