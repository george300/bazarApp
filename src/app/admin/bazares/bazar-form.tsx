"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MONEDAS_BAZAR,
  ZONAS_HORARIAS_BAZAR,
} from "@/lib/validations/bazares";
import {
  createBazar,
  updateBazar,
  type ActionResult,
} from "@/server/actions/bazares";

export interface ValoresBazarForm {
  name: string;
  slug: string;
  address: string;
  phone: string;
  email: string;
  currency: string;
  timezone: string;
  subscriptionFee: string;
  subscriptionCurrency: string;
  subscriptionPeriodDays: string;
  logoUrl?: string | null;
}

const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";
const claseLabel = "text-sm font-medium";

function MensajeError({ mensaje }: { mensaje: string | undefined }) {
  if (!mensaje) return null;
  return <p className="text-sm text-destructive">{mensaje}</p>;
}

/**
 * Alta/edición de bazar. En modo "crear" incluye el ADMIN_BAZAR inicial
 * (email + contraseña temporal que el SUPERADMIN entrega por fuera del sistema).
 */
export function BazarForm({
  modo,
  bazarId,
  valores,
}: {
  modo: "crear" | "editar";
  bazarId?: string;
  valores: ValoresBazarForm;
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
          ? await createBazar(formData)
          : await updateBazar(bazarId as string, formData);

      setResultado(res);
      if (!res.ok) return;

      if (modo === "crear" && res.data?.bazarId) {
        router.push(`/admin/bazares/${res.data.bazarId}`);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {resultado && !resultado.ok && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {resultado.error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="name" className={claseLabel}>Nombre del bazar *</label>
          <Input id="name" name="name" required defaultValue={valores.name} placeholder="Bazar Don Pepe" />
          <MensajeError mensaje={errores?.name?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="slug" className={claseLabel}>Slug único *</label>
          <Input id="slug" name="slug" required defaultValue={valores.slug} placeholder="don-pepe" />
          <MensajeError mensaje={errores?.slug?.[0]} />
          <p className="text-xs text-muted-foreground">Solo minúsculas, números y guiones.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="address" className={claseLabel}>Dirección</label>
          <Input id="address" name="address" defaultValue={valores.address} placeholder="Calle y número" />
          <MensajeError mensaje={errores?.address?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="phone" className={claseLabel}>Teléfono</label>
          <Input id="phone" name="phone" type="tel" defaultValue={valores.phone} placeholder="11 2233 4455" />
          <MensajeError mensaje={errores?.phone?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className={claseLabel}>Email de contacto</label>
          <Input id="email" name="email" type="email" defaultValue={valores.email} placeholder="contacto@bazar.local" />
          <MensajeError mensaje={errores?.email?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="logoUrl" className={claseLabel}>Logo (link de imagen)</label>
          <Input id="logoUrl" name="logoUrl" type="text" inputMode="url" defaultValue={valores.logoUrl ?? ""} placeholder="https://ejemplo.com/logo.png" />
          <MensajeError mensaje={errores?.logoUrl?.[0]} />
          <p className="text-xs text-muted-foreground">Pegá el link directo del logo (no se guarda el archivo en el servidor). Vacío = sin logo.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="currency" className={claseLabel}>Moneda *</label>
          <select id="currency" name="currency" required defaultValue={valores.currency} className={claseSelect}>
            {MONEDAS_BAZAR.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <MensajeError mensaje={errores?.currency?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="timezone" className={claseLabel}>Zona horaria *</label>
          <select id="timezone" name="timezone" required defaultValue={valores.timezone} className={claseSelect}>
            {ZONAS_HORARIAS_BAZAR.map((z) => (
              <option key={z} value={z}>{z}</option>
            ))}
          </select>
          <MensajeError mensaje={errores?.timezone?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="subscriptionFee" className={claseLabel}>Cuota mensual de suscripción *</label>
          <Input id="subscriptionFee" name="subscriptionFee" required inputMode="decimal" defaultValue={valores.subscriptionFee} placeholder="10.00" />
          <MensajeError mensaje={errores?.subscriptionFee?.[0]} />
          <p className="text-xs text-muted-foreground">Ej: 10 = diez por mes. Los abonos que la cubren habilitan el acceso.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="subscriptionCurrency" className={claseLabel}>Moneda de la suscripción *</label>
          <select id="subscriptionCurrency" name="subscriptionCurrency" required defaultValue={valores.subscriptionCurrency} className={claseSelect}>
            {MONEDAS_BAZAR.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <MensajeError mensaje={errores?.subscriptionCurrency?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="subscriptionPeriodDays" className={claseLabel}>Días por cuota (referencia) *</label>
          <Input id="subscriptionPeriodDays" name="subscriptionPeriodDays" required inputMode="numeric" defaultValue={valores.subscriptionPeriodDays} placeholder="30" />
          <MensajeError mensaje={errores?.subscriptionPeriodDays?.[0]} />
          <p className="text-xs text-muted-foreground">Ej: 30 = la cuota cubre un mes; también se puede abonar por 15 días.</p>
        </div>
      </div>

      {modo === "crear" && (
        <fieldset className="rounded-lg border p-4">
          <legend className="px-1 text-sm font-semibold">Encargado inicial (ADMIN_BAZAR)</legend>
          <p className="mb-3 text-xs text-muted-foreground">
            Va a entrar con este email y la contraseña temporal que definas acá.
            Entregásela por un canal seguro; nunca queda registrada en el sistema.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="adminName" className={claseLabel}>Nombre *</label>
              <Input id="adminName" name="adminName" required autoComplete="off" placeholder="Nombre del encargado" />
              <MensajeError mensaje={errores?.adminName?.[0]} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="adminEmail" className={claseLabel}>Email (único en la plataforma) *</label>
              <Input id="adminEmail" name="adminEmail" type="email" required autoComplete="off" placeholder="encargado@bazar.local" />
              <MensajeError mensaje={errores?.adminEmail?.[0]} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="adminPassword" className={claseLabel}>Contraseña temporal (mín. 8) *</label>
              <Input id="adminPassword" name="adminPassword" type="password" required autoComplete="new-password" placeholder="••••••••" />
              <MensajeError mensaje={errores?.adminPassword?.[0]} />
            </div>
          </div>
        </fieldset>
      )}

      <div>
        <Button type="submit" size="lg" disabled={pendiente}>
          {pendiente
            ? "Guardando…"
            : modo === "crear"
              ? "Crear bazar"
              : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
