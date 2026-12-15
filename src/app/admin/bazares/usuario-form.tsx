"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createUsuarioBazar,
  type ActionResult,
} from "@/server/actions/bazares";

const claseLabel = "text-sm font-medium";

// Nuevo ADMIN_BAZAR para un bazar existente (el rol lo fija el servidor).
export function UsuarioBazarForm({ bazarId }: { bazarId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res = await createUsuarioBazar(bazarId, formData);
      setResultado(res);
      if (res.ok) {
        formRef.current?.reset();
        router.refresh();
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
      {resultado && !resultado.ok && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {resultado.error}
        </p>
      )}
      {resultado?.ok && (
        <p className="rounded-md bg-green-600/10 px-3 py-2 text-sm text-green-700">
          Usuario creado. Entregale la contraseña temporal por un canal seguro.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="nuevo-usuario-nombre" className={claseLabel}>Nombre *</label>
          <Input id="nuevo-usuario-nombre" name="name" required autoComplete="off" />
          {errores?.name?.[0] && <p className="text-sm text-destructive">{errores.name[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="nuevo-usuario-email" className={claseLabel}>Email *</label>
          <Input id="nuevo-usuario-email" name="email" type="email" required autoComplete="off" />
          {errores?.email?.[0] && <p className="text-sm text-destructive">{errores.email[0]}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="nuevo-usuario-password" className={claseLabel}>Contraseña temporal *</label>
          <Input id="nuevo-usuario-password" name="password" type="password" required autoComplete="new-password" />
          {errores?.password?.[0] && <p className="text-sm text-destructive">{errores.password[0]}</p>}
        </div>
      </div>
      <div>
        <Button type="submit" variant="secondary" disabled={pendiente}>
          {pendiente ? "Creando…" : "Crear ADMIN_BAZAR"}
        </Button>
      </div>
    </form>
  );
}
