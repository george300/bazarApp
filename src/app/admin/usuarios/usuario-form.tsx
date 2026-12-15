"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  createUsuarioPlataforma,
  resetPasswordUsuario,
  setUsuarioActivoPlataforma,
  updateUsuarioPlataforma,
} from "@/server/actions/usuarios-admin";
import type { ActionResult } from "@/server/actions/bazares";

export interface BazarOpcion {
  id: string;
  name: string;
  slug: string;
}

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

function ErrorCampo({ mensaje }: { mensaje: string | undefined }) {
  if (!mensaje) return null;
  return <p className="text-sm text-destructive">{mensaje}</p>;
}

/** Alta/edición de usuario de la plataforma (los roles los valida el servidor). */
export function UsuarioPlataformaForm({
  modo,
  usuarioId,
  bazares,
  valores,
}: {
  modo: "crear" | "editar";
  usuarioId?: string;
  bazares: BazarOpcion[];
  valores: { name: string; email: string; role: string; bazarId: string };
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult<unknown> | null>(null);
  const [rol, setRol] = useState(valores.role);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;
  const sinBazar = rol === "SUPERADMIN";

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res =
        modo === "crear"
          ? await createUsuarioPlataforma(formData)
          : await updateUsuarioPlataforma(usuarioId as string, formData);
      setResultado(res);
      if (!res.ok) return;

      if (modo === "crear" && res.data && typeof res.data === "object" && "usuarioId" in res.data) {
        router.push(`/admin/usuarios/${(res.data as { usuarioId: string }).usuarioId}`);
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
      {resultado?.ok && modo === "editar" && (
        <p className="rounded-md bg-green-600/10 px-3 py-2 text-sm text-green-700">
          Cambios guardados.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="u-name" className={claseLabel}>Nombre *</label>
          <Input id="u-name" name="name" required defaultValue={valores.name} placeholder="María Gómez" />
          <ErrorCampo mensaje={errores?.name?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="u-email" className={claseLabel}>Email (login) *</label>
          <Input id="u-email" name="email" type="email" required defaultValue={valores.email} placeholder="usuario@email.com" />
          <ErrorCampo mensaje={errores?.email?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="u-role" className={claseLabel}>Rol *</label>
          <select
            id="u-role"
            name="role"
            value={rol}
            onChange={(e) => setRol(e.target.value)}
            className={claseSelect}
          >
            <option value="ADMIN_BAZAR">Administrador de bazar</option>
            <option value="EMPLEADO">Empleado</option>
            <option value="SUPERADMIN">Superadmin (plataforma)</option>
          </select>
          <ErrorCampo mensaje={errores?.role?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="u-bazar" className={claseLabel}>Bazar</label>
          <select
            id="u-bazar"
            name="bazarId"
            defaultValue={valores.bazarId}
            disabled={sinBazar}
            className={claseSelect}
          >
            <option value="">{sinBazar ? "Sin bazar (plataforma)" : "— Elegí un bazar —"}</option>
            {bazares.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.slug})
              </option>
            ))}
          </select>
          <ErrorCampo mensaje={errores?.bazarId?.[0]} />
        </div>
        {modo === "crear" && (
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="u-password" className={claseLabel}>Contraseña temporal (mín. 8) *</label>
            <Input id="u-password" name="password" type="password" required autoComplete="new-password" placeholder="••••••••" />
            <ErrorCampo mensaje={errores?.password?.[0]} />
            <p className="text-xs text-muted-foreground">
              Entregásela por un canal seguro; no queda registrada en el sistema.
            </p>
          </div>
        )}
      </div>

      <div>
        <Button type="submit" size="lg" disabled={pendiente}>
          {pendiente ? "Guardando…" : modo === "crear" ? "Crear usuario" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}

/** Activar/desactivar un usuario de la plataforma. */
export function UsuarioActivoPlataformaForm({
  usuarioId,
  activo,
}: {
  usuarioId: string;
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
      const res = await setUsuarioActivoPlataforma(formData);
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
        <input type="hidden" name="userId" value={usuarioId} />
        <input type="hidden" name="activo" value={activo ? "false" : "true"} />
        <Button type="submit" size="sm" variant="outline" disabled={pendiente}>
          {pendiente ? "…" : activo ? "Desactivar" : "Activar"}
        </Button>
        {error && <span className="text-sm text-destructive">{error}</span>}
      </form>

      <ConfirmDialog
        abierto={mostrarConfirmacion}
        titulo="Desactivar usuario"
        mensaje="¿Desactivar este usuario? No va a poder ingresar hasta que lo reactivés."
        textoConfirmar="Sí, desactivar"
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

/** Reset de contraseña con clave temporal nueva. */
export function ResetPasswordForm({ usuarioId }: { usuarioId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const confirmadoRef = useRef(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult | null>(null);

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
      const res = await resetPasswordUsuario(usuarioId, formData);
      setResultado(res);
      if (res.ok) {
        e.currentTarget.reset();
        router.refresh();
      }
    });
  }

  return (
    <>
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-2">
      {resultado && !resultado.ok && (
        <p role="alert" className="text-sm text-destructive">{resultado.error}</p>
      )}
      {resultado?.ok && (
        <p className="text-sm text-green-700">Contraseña temporal actualizada.</p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <label htmlFor="reset-password" className={claseLabel}>Nueva contraseña temporal (mín. 8)</label>
          <Input id="reset-password" name="password" type="password" required autoComplete="new-password" />
          {resultado && !resultado.ok && resultado.fieldErrors?.password?.[0] && (
            <p className="text-sm text-destructive">{resultado.fieldErrors.password[0]}</p>
          )}
        </div>
        <Button type="submit" variant="secondary" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Resetear contraseña"}
        </Button>
      </div>
    </form>

    <ConfirmDialog
      abierto={mostrarConfirmacion}
      titulo="Resetear contraseña"
      mensaje="¿Generar una contraseña temporal nueva para este usuario? La anterior deja de funcionar."
      textoConfirmar="Sí, resetear"
      variante="default"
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
