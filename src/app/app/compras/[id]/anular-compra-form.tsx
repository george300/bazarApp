"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { anularCompra } from "@/server/actions/compras";

/** Anulación de compra (solo ADMIN_BAZAR en el servidor): revierte stock y egreso. */
export function AnularCompraForm({ compraId }: { compraId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const confirmadoRef = useRef(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const motivo = String(formData.get("reason") ?? "").trim();
    if (!motivo) {
      setError("El motivo de anulación es obligatorio.");
      return;
    }
    if (!confirmadoRef.current) {
      setMostrarConfirmacion(true);
      return;
    }
    confirmadoRef.current = false;
    setMostrarConfirmacion(false);

    iniciar(async () => {
      const res = await anularCompra(formData);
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
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-2">
        <input type="hidden" name="compraId" value={compraId} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="anular-compra-motivo" className="text-sm font-medium">
            Motivo de anulación *
          </label>
          <Input id="anular-compra-motivo" name="reason" placeholder="Ej: mercadería devuelta al proveedor" />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div>
          <Button type="submit" variant="destructive" disabled={pendiente}>
            {pendiente ? "Anulando…" : "Anular compra"}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        abierto={mostrarConfirmacion}
        titulo="Anular compra"
        mensaje="¿Anular esta compra? Se retira el stock ingresado y se revierte el egreso de caja."
        textoConfirmar="Sí, anular compra"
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
