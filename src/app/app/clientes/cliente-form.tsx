"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createCliente, updateCliente } from "@/server/actions/clientes";
import type { ActionResult } from "@/server/actions/bazares";

export interface ValoresClienteForm {
  name: string;
  documentId: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  creditLimit: string;
}

const claseLabel = "text-sm font-medium";

function ErrorCampo({ mensaje }: { mensaje: string | undefined }) {
  if (!mensaje) return null;
  return <p className="text-sm text-destructive">{mensaje}</p>;
}

export function ClienteForm({
  modo,
  clienteId,
  valores,
}: {
  modo: "crear" | "editar";
  clienteId?: string;
  valores: ValoresClienteForm;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult<unknown> | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res =
        modo === "crear"
          ? await createCliente(formData)
          : await updateCliente(clienteId as string, formData);
      setResultado(res);
      if (!res.ok) return;

      if (modo === "crear" && res.data && typeof res.data === "object" && "clienteId" in res.data) {
        router.push(`/app/clientes/${(res.data as { clienteId: string }).clienteId}`);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {resultado && !resultado.ok && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {resultado.error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="name" className={claseLabel}>Nombre *</label>
          <Input id="name" name="name" required defaultValue={valores.name} placeholder="María Gómez" />
          <ErrorCampo mensaje={errores?.name?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="documentId" className={claseLabel}>Cédula / RUC</label>
          <Input id="documentId" name="documentId" defaultValue={valores.documentId} placeholder="Ej: 1712345678" />
          {errores?.documentId?.[0] && <p className="text-sm text-destructive">{errores.documentId[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="phone" className={claseLabel}>Teléfono</label>
          <Input id="phone" name="phone" type="tel" defaultValue={valores.phone} placeholder="11 2233 4455" />
          <ErrorCampo mensaje={errores?.phone?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className={claseLabel}>Email</label>
          <Input id="email" name="email" type="email" defaultValue={valores.email} placeholder="maria@email.com" />
          <ErrorCampo mensaje={errores?.email?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="address" className={claseLabel}>Dirección</label>
          <Input id="address" name="address" defaultValue={valores.address} placeholder="Calle y número" />
          <ErrorCampo mensaje={errores?.address?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="creditLimit" className={claseLabel}>Límite de fiado (vacío = sin límite)</label>
          <Input id="creditLimit" name="creditLimit" inputMode="decimal" defaultValue={valores.creditLimit} placeholder="50000" />
          <ErrorCampo mensaje={errores?.creditLimit?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="notes" className={claseLabel}>Notas</label>
          <Input id="notes" name="notes" defaultValue={valores.notes} placeholder="Opcional…" />
          <ErrorCampo mensaje={errores?.notes?.[0]} />
        </div>
      </div>

      <div>
        <Button type="submit" size="lg" disabled={pendiente}>
          {pendiente ? "Guardando…" : modo === "crear" ? "Crear cliente" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
