"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { setProductoActivo } from "@/server/actions/productos";

// Activar/desactivar un producto (no se borra: queda el historial de movimientos).
export function ProductoActivoForm({
  productoId,
  activo,
}: {
  productoId: string;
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
      const res = await setProductoActivo(formData);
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
        <input type="hidden" name="productoId" value={productoId} />
        <input type="hidden" name="activo" value={activo ? "false" : "true"} />
        <Button type="submit" size="sm" variant="outline" disabled={pendiente}>
          {pendiente ? "…" : activo ? "Desactivar producto" : "Activar producto"}
        </Button>
        {error && <span className="text-sm text-destructive">{error}</span>}
      </form>

      <ConfirmDialog
        abierto={mostrarConfirmacion}
        titulo="Desactivar producto"
        mensaje="¿Desactivar este producto? Deja de aparecer en ventas y listados. El historial se conserva."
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
