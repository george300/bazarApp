"use client";

import { Button } from "@/components/ui/button";

/**
 * Modal de confirmación reutilizable (reemplaza a window.confirm/alert).
 */
export function ConfirmDialog({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = "Sí, continuar",
  textoCancelar = "Cancelar",
  variante = "destructive",
  pendiente = false,
  onConfirmar,
  onCancelar,
}: {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  variante?: "destructive" | "default";
  pendiente?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={onCancelar}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-background p-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold">{titulo}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{mensaje}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancelar} disabled={pendiente}>
            {textoCancelar}
          </Button>
          <Button
            type="button"
            variant={variante === "destructive" ? "destructive" : "default"}
            onClick={onConfirmar}
            disabled={pendiente}
          >
            {textoConfirmar}
          </Button>
        </div>
      </div>
    </div>
  );
}
