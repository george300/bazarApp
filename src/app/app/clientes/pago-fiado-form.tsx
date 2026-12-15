"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registrarPagoFiado } from "@/server/actions/clientes";
import type { ActionResult } from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/** Cobro de una deuda (fiado): entra a caja y baja el saldo del cliente. */
export function PagoFiadoForm({ clienteId }: { clienteId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await registrarPagoFiado(clienteId, formData);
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
          Pago registrado. El saldo se actualizó.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pago-monto" className={claseLabel}>Monto *</label>
          <Input id="pago-monto" name="monto" required inputMode="decimal" placeholder="1000" />
          {errores?.monto?.[0] && <p className="text-sm text-destructive">{errores.monto[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pago-metodo" className={claseLabel}>Método</label>
          <select id="pago-metodo" name="paymentMethod" defaultValue="EFECTIVO" className={claseSelect}>
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
          </select>
          {errores?.paymentMethod?.[0] && (
            <p className="text-sm text-destructive">{errores.paymentMethod[0]}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pago-notas" className={claseLabel}>Notas</label>
          <Input id="pago-notas" name="notes" placeholder="Opcional…" />
        </div>
      </div>
      <div>
        <Button type="submit" variant="secondary" disabled={pendiente}>
          {pendiente ? "Registrando…" : "Registrar pago"}
        </Button>
      </div>
    </form>
  );
}
