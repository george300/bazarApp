"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { setBazarEstado } from "@/server/actions/bazares";

// Suspender/reactivar un bazar (con modal de confirmación).
// Al suspender, ningún usuario del bazar puede operar (getCurrentBazar lo bloquea).
export function EstadoBazarForm({
  bazarId,
  estadoActual,
}: {
  bazarId: string;
  estadoActual: "ACTIVO" | "SUSPENDIDO";
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const confirmadoRef = useRef(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const suspender = estadoActual === "ACTIVO";

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!confirmadoRef.current) {
      setMostrarConfirmacion(true);
      return;
    }
    confirmadoRef.current = false;
    setMostrarConfirmacion(false);

    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await setBazarEstado(formData);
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
      <form ref={formRef} onSubmit={onSubmit} className="flex items-center gap-3">
        <input type="hidden" name="bazarId" value={bazarId} />
        <input type="hidden" name="estado" value={suspender ? "SUSPENDIDO" : "ACTIVO"} />
        <Button
          type="submit"
          size="sm"
          variant={suspender ? "destructive" : "default"}
          disabled={pendiente}
        >
          {pendiente ? "Guardando…" : suspender ? "Suspender bazar" : "Reactivar bazar"}
        </Button>
        {error && <span className="text-sm text-destructive">{error}</span>}
      </form>

      <ConfirmDialog
        abierto={mostrarConfirmacion}
        titulo={suspender ? "Suspender bazar" : "Reactivar bazar"}
        mensaje={
          suspender
            ? "¿Suspender este bazar? Sus usuarios no van a poder ingresar ni operar hasta reactivarlo. Los datos no se borran."
            : "¿Reactivar este bazar? Sus usuarios van a poder ingresar y operar de nuevo (si su suscripción está vigente)."
        }
        textoConfirmar={suspender ? "Sí, suspender" : "Sí, reactivar"}
        variante={suspender ? "destructive" : "default"}
        pendiente={pendiente}
        onCancelar={() => setMostrarConfirmacion(false)}
        onConfirmar={() => {
          confirmadoRef.current = true;
          formRef.current?.requestSubmit();
        }}
      />
    </>
  );
}
