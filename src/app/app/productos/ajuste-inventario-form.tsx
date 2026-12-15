"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ajustarInventario } from "@/server/actions/productos";
import type { ActionResult } from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Ajuste manual de inventario: ENTRADA (suma), SALIDA (resta, con motivo)
 * o AJUSTE (se carga el stock contado nuevo, con motivo).
 * Siempre queda en el log de movimientos, con usuario y bazar.
 */
export function AjusteInventarioForm({ productoId }: { productoId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);
  const [tipo, setTipo] = useState("ENTRADA");
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await ajustarInventario(productoId, formData);
      setResultado(res);
      if (res.ok) {
        formRef.current?.reset();
        setTipo("ENTRADA");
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
          Inventario actualizado.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ajuste-tipo" className={claseLabel}>Tipo</label>
          <select
            id="ajuste-tipo"
            name="tipo"
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            className={claseSelect}
          >
            <option value="ENTRADA">Entrada (+)</option>
            <option value="SALIDA">Salida (−)</option>
            <option value="AJUSTE">Ajuste por conteo</option>
          </select>
          {errores?.tipo?.[0] && <p className="text-sm text-destructive">{errores.tipo[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ajuste-cantidad" className={claseLabel}>
            {tipo === "AJUSTE" ? "Stock contado (nuevo) *" : "Cantidad *"}
          </label>
          <Input id="ajuste-cantidad" name="cantidad" required inputMode="decimal" placeholder="0" />
          {errores?.cantidad?.[0] && <p className="text-sm text-destructive">{errores.cantidad[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ajuste-motivo" className={claseLabel}>
            Motivo {tipo === "ENTRADA" ? "(opcional)" : "*"}
          </label>
          <Input id="ajuste-motivo" name="reason" placeholder="merma, error de conteo, robo…" />
          {errores?.reason?.[0] && <p className="text-sm text-destructive">{errores.reason[0]}</p>}
        </div>
      </div>
      <div>
        <Button type="submit" variant="secondary" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Registrar movimiento"}
        </Button>
      </div>
    </form>
  );
}
