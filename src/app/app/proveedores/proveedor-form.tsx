"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createProveedor, updateProveedor } from "@/server/actions/proveedores";
import type { ActionResult } from "@/server/actions/bazares";

export interface ValoresProveedorForm {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

const claseLabel = "text-sm font-medium";

export function ProveedorForm({
  modo,
  proveedorId,
  valores,
}: {
  modo: "crear" | "editar";
  proveedorId?: string;
  valores: ValoresProveedorForm;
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
          ? await createProveedor(formData)
          : await updateProveedor(proveedorId as string, formData);
      setResultado(res);
      if (!res.ok) return;

      if (modo === "crear" && res.data && typeof res.data === "object" && "proveedorId" in res.data) {
        router.push(`/app/proveedores/${(res.data as { proveedorId: string }).proveedorId}`);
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
          <label htmlFor="name" className={claseLabel}>Nombre / razón social *</label>
          <Input id="name" name="name" required defaultValue={valores.name} placeholder="Distribuidora Sur S.R.L." />
          {errores?.name?.[0] && <p className="text-sm text-destructive">{errores.name[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="phone" className={claseLabel}>Teléfono</label>
          <Input id="phone" name="phone" type="tel" defaultValue={valores.phone} placeholder="11 2233 4455" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className={claseLabel}>Email</label>
          <Input id="email" name="email" type="email" defaultValue={valores.email} placeholder="ventas@distribuidora.local" />
          {errores?.email?.[0] && <p className="text-sm text-destructive">{errores.email[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="address" className={claseLabel}>Dirección</label>
          <Input id="address" name="address" defaultValue={valores.address} placeholder="Calle y número" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="notes" className={claseLabel}>Notas</label>
          <Input id="notes" name="notes" defaultValue={valores.notes} placeholder="Opcional…" />
        </div>
      </div>
      <div>
        <Button type="submit" size="lg" disabled={pendiente}>
          {pendiente ? "Guardando…" : modo === "crear" ? "Crear proveedor" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
