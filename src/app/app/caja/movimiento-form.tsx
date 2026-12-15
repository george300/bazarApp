"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createMovimientoCaja } from "@/server/actions/caja";
import type { ActionResult } from "@/server/actions/bazares";

export interface CategoriaOpcion {
  id: string;
  name: string;
  type: "INGRESO" | "EGRESO";
}

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/** Movimiento manual de caja: ingreso extra o gasto/egreso del día. */
export function MovimientoCajaForm({
  categorias,
  fechaHoy,
}: {
  categorias: CategoriaOpcion[];
  fechaHoy: string;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  const [tipo, setTipo] = useState<"INGRESO" | "EGRESO">("EGRESO");
  const [categoriaId, setCategoriaId] = useState("");

  const opciones = useMemo(
    () => categorias.filter((c) => c.type === tipo),
    [categorias, tipo],
  );

  function cambiarTipo(nuevo: "INGRESO" | "EGRESO") {
    setTipo(nuevo);
    const primera = categorias.find((c) => c.type === nuevo);
    setCategoriaId(primera?.id ?? "");
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await createMovimientoCaja(formData);
      setResultado(res);
      if (res.ok) {
        e.currentTarget.reset();
        setTipo("EGRESO");
        const primera = categorias.find((c) => c.type === "EGRESO");
        setCategoriaId(primera?.id ?? "");
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      {resultado && !resultado.ok && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {resultado.error}
        </p>
      )}
      {resultado?.ok && (
        <p className="rounded-md bg-green-600/10 px-3 py-2 text-sm text-green-700">
          Movimiento registrado en caja.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-tipo" className={claseLabel}>Tipo</label>
          <select
            id="caja-tipo"
            name="tipo"
            value={tipo}
            onChange={(e) => cambiarTipo(e.target.value as "INGRESO" | "EGRESO")}
            className={claseSelect}
          >
            <option value="EGRESO">Egreso (gasto)</option>
            <option value="INGRESO">Ingreso extra</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-categoria" className={claseLabel}>Categoría</label>
          <select
            id="caja-categoria"
            name="categoryId"
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            className={claseSelect}
          >
            <option value="">— General —</option>
            {opciones.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {errores?.categoryId?.[0] && (
            <p className="text-sm text-destructive">{errores.categoryId[0]}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-descripcion" className={claseLabel}>Descripción *</label>
          <Input id="caja-descripcion" name="descripcion" required placeholder="Ej: pago de luz, venta de punto…" />
          {errores?.descripcion?.[0] && (
            <p className="text-sm text-destructive">{errores.descripcion[0]}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-monto" className={claseLabel}>Monto *</label>
          <Input id="caja-monto" name="monto" required inputMode="decimal" placeholder="1000" />
          {errores?.monto?.[0] && <p className="text-sm text-destructive">{errores.monto[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-metodo" className={claseLabel}>Método</label>
          <select id="caja-metodo" name="paymentMethod" defaultValue="EFECTIVO" className={claseSelect}>
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="caja-fecha" className={claseLabel}>Fecha</label>
          <Input id="caja-fecha" name="fecha" type="date" required defaultValue={fechaHoy} />
          {errores?.fecha?.[0] && <p className="text-sm text-destructive">{errores.fecha[0]}</p>}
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
