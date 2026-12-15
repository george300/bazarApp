"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cerrarCaja } from "@/server/actions/caja";
import type { ActionResult } from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";

/** Cierre de caja diario con arqueo: el esperado lo calcula el servidor. */
export function CierreForm({ fechaHoy }: { fechaHoy: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const confirmadoRef = useRef(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!confirmadoRef.current) {
      setMostrarConfirmacion(true);
      return;
    }
    confirmadoRef.current = false;
    setMostrarConfirmacion(false);
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await cerrarCaja(formData);
      setResultado(res);
      if (res.ok) router.refresh();
    });
  }

  return (
    <>
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
        {resultado && !resultado.ok && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {resultado.error}
          </p>
        )}
        {resultado?.ok && (
          <p className="rounded-md bg-green-600/10 px-3 py-2 text-sm text-green-700">
            Caja cerrada. El detalle quedó en el historial de cierres.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cierre-fecha" className={claseLabel}>Fecha del cierre *</label>
            <Input id="cierre-fecha" name="fecha" type="date" required defaultValue={fechaHoy} />
            {errores?.fecha?.[0] && <p className="text-sm text-destructive">{errores.fecha[0]}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cierre-contado" className={claseLabel}>Efectivo contado (arqueo) *</label>
            <Input id="cierre-contado" name="montoContado" required inputMode="decimal" placeholder="0" />
            {errores?.montoContado?.[0] && (
              <p className="text-sm text-destructive">{errores.montoContado[0]}</p>
            )}
          </div>
        </div>
        <div>
          <Button type="submit" disabled={pendiente}>
            {pendiente ? "Cerrando…" : "Cerrar caja"}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        abierto={mostrarConfirmacion}
        titulo="Cerrar caja"
        mensaje="¿Cerrar la caja de ese día con el monto contado? El cierre queda registrado y no se edita."
        textoConfirmar="Sí, cerrar caja"
        variante="default"
        pendiente={pendiente}
        onCancelar={() => setMostrarConfirmacion(false)}
        onConfirmar={() => {
          confirmadoRef.current = true;
          formRef.current?.requestSubmit();
        }}
      />
    </>
  );
}
