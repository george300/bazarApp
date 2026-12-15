"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { setClienteActivo } from "@/server/actions/clientes";

// Activar/desactivar un cliente (no se borra: queda su historial y su fiado).
export function ClienteActivoForm({
  clienteId,
  activo,
}: {
  clienteId: string;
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
      const res = await setClienteActivo(formData);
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
        <input type="hidden" name="clienteId" value={clienteId} />
        <input type="hidden" name="activo" value={activo ? "false" : "true"} />
        <Button type="submit" size="sm" variant="outline" disabled={pendiente}>
          {pendiente ? "…" : activo ? "Desactivar cliente" : "Activar cliente"}
        </Button>
        {error && <span className="text-sm text-destructive">{error}</span>}
      </form>

      <ConfirmDialog
        abierto={mostrarConfirmacion}
        titulo="Desactivar cliente"
        mensaje="¿Desactivar este cliente? No va a poder comprar a fiado hasta reactivarlo."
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
