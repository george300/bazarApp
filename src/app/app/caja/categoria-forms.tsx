"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createCategoria, setCategoriaActiva } from "@/server/actions/caja";
import type { ActionResult } from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

/** Alta de categoría manual de caja para este bazar. */
export function CategoriaForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await createCategoria(formData);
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
      <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cat-nombre" className={claseLabel}>Nombre *</label>
          <Input id="cat-nombre" name="name" required placeholder="Ej: Pago delivery" />
          {errores?.name?.[0] && <p className="text-sm text-destructive">{errores.name[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cat-tipo" className={claseLabel}>Tipo</label>
          <select id="cat-tipo" name="tipo" defaultValue="EGRESO" className={claseSelect}>
            <option value="EGRESO">Egreso</option>
            <option value="INGRESO">Ingreso</option>
          </select>
        </div>
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Creando…" : "Crear categoría"}
        </Button>
      </div>
    </form>
  );
}

/** Activar/desactivar una categoría (el historial conserva su nombre snapshot). */
export function CategoriaActivaForm({
  categoriaId,
  activa,
}: {
  categoriaId: string;
  activa: boolean;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await setCategoriaActiva(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex items-center gap-2">
      <input type="hidden" name="categoriaId" value={categoriaId} />
      <input type="hidden" name="activo" value={activa ? "false" : "true"} />
      <Button type="submit" size="sm" variant="outline" disabled={pendiente}>
        {pendiente ? "…" : activa ? "Desactivar" : "Activar"}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </form>
  );
}
