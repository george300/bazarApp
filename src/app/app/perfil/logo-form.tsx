"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteLogoBazar, updateLogoBazar } from "@/server/actions/perfil";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Logo por LINK externo: se pega la URL de la imagen (no se sube archivo
 * al servidor). Al guardar, el logo se muestra en el encabezado.
 */
export function LogoBazarForm({ logoUrl }: { logoUrl: string | null }) {
  const router = useRouter();
  const [urlTexto, setUrlTexto] = useState(logoUrl ?? "");
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  const urlLimpia = urlTexto.trim();
  const esExterna = urlLimpia.startsWith("http://") || urlLimpia.startsWith("https://");
  const sinCambios = urlLimpia === (logoUrl ?? "");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res: ActionResult = await updateLogoBazar(formData);
      if (!res.ok) {
        setError(res.error);
        setExito(false);
        return;
      }
      setError(null);
      setExito(true);
      router.refresh();
    });
  }

  function onEliminar() {
    iniciar(async () => {
      const res = await deleteLogoBazar();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setExito(false);
      setUrlTexto("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        {esExterna ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={urlLimpia}
            alt="Logo del bazar"
            referrerPolicy="no-referrer"
            className="h-20 w-20 shrink-0 rounded-xl border bg-muted object-contain p-1"
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border bg-muted text-xs text-muted-foreground">
            Sin logo
          </div>
        )}
        <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          <p>Pegá el link directo de la imagen (cualquier servidor).</p>
          {logoUrl && (
            <button
              type="button"
              className="w-fit text-xs text-destructive underline underline-offset-4"
              onClick={() => setConfirmarEliminar(true)}
              disabled={pendiente}
            >
              Eliminar logo
            </button>
          )}
        </div>
      </div>

      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <label htmlFor="logo-url-input" className="text-sm font-medium">
            URL del logo
          </label>
          <Input
            id="logo-url-input"
            name="logoUrl"
            type="text"
            inputMode="url"
            value={urlTexto}
            onChange={(e) => {
              setUrlTexto(e.target.value);
              setExito(false);
            }}
            placeholder="https://ejemplo.com/logo.png"
          />
        </div>
        <Button type="submit" disabled={pendiente || !esExterna || sinCambios} size="sm">
          {pendiente ? "Guardando…" : "Guardar logo"}
        </Button>
      </form>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {exito && <p className="text-sm text-green-700">Logo actualizado correctamente.</p>}

      <ConfirmDialog
        abierto={confirmarEliminar}
        titulo="Eliminar logo"
        mensaje="¿Eliminar el logo del bazar? No podrás recuperarlo."
        textoConfirmar="Sí, eliminar"
        pendiente={pendiente}
        onCancelar={() => setConfirmarEliminar(false)}
        onConfirmar={() => {
          setConfirmarEliminar(false);
          onEliminar();
        }}
      />
    </div>
  );
}
