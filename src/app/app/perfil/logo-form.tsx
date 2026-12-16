"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteLogoBazar, updateLogoBazar } from "@/server/actions/perfil";

export function LogoBazarForm({ logoUrl }: { logoUrl: string | null }) {
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  function onArchivoElegido(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setPreview(URL.createObjectURL(archivo));
    setError(null);
    setExito(false);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await updateLogoBazar(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setExito(true);
      setPreview(null);
      formRef.current?.reset();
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
      setPreview(null);
    });
  }

  const imagenMostrada = preview ?? logoUrl;

  return (
    <div className="flex flex-col gap-4">
      {/* Vista previa */}
      <div className="flex items-center gap-4">
        {imagenMostrada ? (
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border bg-muted">
            <Image
              src={imagenMostrada}
              alt="Logo del bazar"
              fill
              className="object-contain p-1"
              unoptimized={imagenMostrada.startsWith("blob:")}
            />
          </div>
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border bg-muted text-xs text-muted-foreground">
            Sin logo
          </div>
        )}
        <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          <p>PNG, JPG o WebP · máx. 2 MB</p>
          {logoUrl && !preview && (
            <button
              type="button"
              className="w-fit text-destructive underline underline-offset-4 text-xs"
              onClick={() => setConfirmarEliminar(true)}
              disabled={pendiente}
            >
              Eliminar logo
            </button>
          )}
        </div>
      </div>

      {/* Formulario de subida */}
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="logo-input" className="text-sm font-medium">
            Nuevo logo
          </label>
          <input
            ref={inputRef}
            id="logo-input"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={onArchivoElegido}
            className="text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium"
          />
        </div>
        <Button type="submit" disabled={pendiente || !preview} size="sm">
          {pendiente ? "Guardando…" : "Guardar logo"}
        </Button>
        {preview && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pendiente}
            onClick={() => {
              setPreview(null);
              formRef.current?.reset();
            }}
          >
            Cancelar
          </Button>
        )}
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
