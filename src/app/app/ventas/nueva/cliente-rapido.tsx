"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { crearClienteDesdePOS } from "@/server/actions/clientes";
import type { ClientePosDTO } from "@/server/actions/clientes";
import type { ActionResult } from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";

/**
 * Alta rápida de cliente desde el POS: cédula, nombre, apellido, celular,
 * correo y dirección. Al guardar, el cliente queda seleccionado en la venta.
 */
export function ClienteRapidoPos({
  onCreated,
}: {
  onCreated: (cliente: ClientePosDTO) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult<ClientePosDTO> | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await crearClienteDesdePOS({
        documentId: String(formData.get("documentId") ?? ""),
        nombre: String(formData.get("nombre") ?? ""),
        apellido: String(formData.get("apellido") ?? ""),
        telefono: String(formData.get("telefono") ?? ""),
        correo: String(formData.get("correo") ?? ""),
        direccion: String(formData.get("direccion") ?? ""),
      });
      setResultado(res);
      if (res.ok && res.data) {
        onCreated(res.data);
        setAbierto(false);
        setResultado(null);
      }
    });
  }

  return (
    <>
      <Button type="button" size="sm" variant="secondary" onClick={() => setAbierto(true)}>
        + Nuevo cliente
      </Button>

      {abierto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Nuevo cliente"
        >
          <form
            onSubmit={onSubmit}
            className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-background p-4 sm:rounded-2xl"
          >
            <h2 className="text-lg font-bold">Nuevo cliente</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Se guarda en este bazar y queda seleccionado para la venta.
            </p>

            {resultado && !resultado.ok && (
              <p role="alert" className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {resultado.error}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-cliente-nombre" className={claseLabel}>Nombre *</label>
                <Input id="pos-cliente-nombre" name="nombre" required autoComplete="off" placeholder="María" />
                {errores?.nombre?.[0] && <p className="text-sm text-destructive">{errores.nombre[0]}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-cliente-apellido" className={claseLabel}>Apellido</label>
                <Input id="pos-cliente-apellido" name="apellido" autoComplete="off" placeholder="Gómez" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-cliente-cedula" className={claseLabel}>Cédula / RUC</label>
                <Input id="pos-cliente-cedula" name="documentId" inputMode="numeric" autoComplete="off" placeholder="1712345678" />
                {errores?.documentId?.[0] && (
                  <p className="text-sm text-destructive">{errores.documentId[0]}</p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-cliente-telefono" className={claseLabel}>Celular *</label>
                <Input id="pos-cliente-telefono" name="telefono" type="tel" required autoComplete="off" placeholder="11 2233 4455" />
                {errores?.telefono?.[0] && (
                  <p className="text-sm text-destructive">{errores.telefono[0]}</p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-cliente-correo" className={claseLabel}>Correo</label>
                <Input id="pos-cliente-correo" name="correo" type="email" autoComplete="off" placeholder="maria@email.com" />
                {errores?.correo?.[0] && <p className="text-sm text-destructive">{errores.correo[0]}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-cliente-direccion" className={claseLabel}>Dirección</label>
                <Input id="pos-cliente-direccion" name="direccion" autoComplete="off" placeholder="Calle y número" />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAbierto(false)}
                disabled={pendiente}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={pendiente}>
                {pendiente ? "Guardando…" : "Guardar y seleccionar"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
