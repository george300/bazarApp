"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createBancoMovimiento } from "@/server/actions/banco";
import type { ActionResult } from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/** Depósito/retiro del banco del barrio (libreta). */
export function BancoForm({ fechaHoy }: { fechaHoy: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await createBancoMovimiento(formData);
      setResultado(res);
      if (res.ok) {
        formRef.current?.reset();
        router.refresh();
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
      {resultado && !resultado.ok && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {resultado.error}
        </p>
      )}
      {resultado?.ok && (
        <p className="rounded-md bg-green-600/10 px-3 py-2 text-sm text-green-700">
          Movimiento del banco registrado.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="banco-tipo" className={claseLabel}>Tipo</label>
          <select id="banco-tipo" name="tipo" defaultValue="DEPOSITO" className={claseSelect}>
            <option value="DEPOSITO">Depósito</option>
            <option value="RETIRO">Retiro</option>
          </select>
          {errores?.tipo?.[0] && <p className="text-sm text-destructive">{errores.tipo[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="banco-monto" className={claseLabel}>Monto *</label>
          <Input id="banco-monto" name="monto" required inputMode="decimal" placeholder="1000" />
          {errores?.monto?.[0] && <p className="text-sm text-destructive">{errores.monto[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="banco-fecha" className={claseLabel}>Fecha</label>
          <Input id="banco-fecha" name="fecha" type="date" required defaultValue={fechaHoy} />
          {errores?.fecha?.[0] && <p className="text-sm text-destructive">{errores.fecha[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="banco-referencia" className={claseLabel}>Nro. de libreta/comprobante</label>
          <Input id="banco-referencia" name="referencia" placeholder="Opcional…" />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="banco-concepto" className={claseLabel}>Concepto</label>
          <Input id="banco-concepto" name="concepto" placeholder="Opcional…" />
        </div>
      </div>
      <div>
        <Button type="submit" variant="secondary" disabled={pendiente}>
          {pendiente ? "Registrando…" : "Registrar movimiento"}
        </Button>
      </div>
    </form>
  );
}
