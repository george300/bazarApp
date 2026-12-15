"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { setUsuarioActivo } from "@/server/actions/bazares";

// Activar/desactivar un usuario de bazar (no puede dejar el bazar sin ADMIN_BAZAR).
export function UsuarioActivoForm({
  bazarId,
  userId,
  activo,
}: {
  bazarId: string;
  userId: string;
  activo: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const confirmadoRef = useRef(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activo && !confirmadoRef.current) {
      setMostrarConfirmacion(true);
      return;
    }
    confirmadoRef.current = false;
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await setUsuarioActivo(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      router.refresh();
    });
  }

  return (
    <>
      <form ref={formRef} onSubmit={onSubmit} className="flex items-center gap-2">
        <input type="hidden" name="bazarId" value={bazarId} />
        <input type="hidden" name="userId" value={userId} />
        <input type="hidden" name="activo" value={activo ? "false" : "true"} />
        <Button type="submit" size="sm" variant="outline" disabled={pendiente}>
          {pendiente ? "…" : activo ? "Desactivar" : "Activar"}
        </Button>
        {error && <span className="max-w-56 text-xs text-destructive">{error}</span>}
      </form>

      <ConfirmDialog
        abierto={mostrarConfirmacion}
        titulo="Desactivar usuario"
        mensaje="¿Desactivar este usuario? No va a poder ingresar hasta que lo reactivés."
        textoConfirmar="Sí, desactivar"
        onCancelar={() => setMostrarConfirmacion(false)}
        onConfirmar={() => {
          confirmadoRef.current = true;
          formRef.current?.requestSubmit();
        }}
      />
    </>
  );
}
