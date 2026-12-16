import { getCurrentBazar } from "@/lib/tenant";
import { formatearFecha } from "@/lib/format";
import { LogoBazarForm } from "./logo-form";

export default async function PerfilPage() {
  const { bazar, user } = await getCurrentBazar();

  const rolLabel =
    user.role === "ADMIN_BAZAR" ? "Administrador" : "Empleado";

  return (
    <section className="mx-auto flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Mi perfil</h1>
        <p className="text-sm text-muted-foreground">
          Tus datos de acceso y la configuración visual del bazar.
        </p>
      </div>

      {/* Datos del usuario */}
      <div className="rounded-xl border p-4">
        <h2 className="mb-3 font-semibold">Datos de la cuenta</h2>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Nombre</dt>
            <dd className="font-medium">{user.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-medium break-all">{user.email}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Rol</dt>
            <dd className="font-medium">{rolLabel}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Último ingreso</dt>
            <dd className="font-medium">
              {user.lastLoginAt
                ? formatearFecha(user.lastLoginAt, bazar.timezone, true)
                : "—"}
            </dd>
          </div>
        </dl>
      </div>

      {/* Datos del bazar */}
      <div className="rounded-xl border p-4">
        <h2 className="mb-3 font-semibold">Bazar</h2>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Nombre</dt>
            <dd className="font-medium">{bazar.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Moneda</dt>
            <dd className="font-medium">{bazar.currency}</dd>
          </div>
          {bazar.phone && (
            <div>
              <dt className="text-muted-foreground">Teléfono</dt>
              <dd className="font-medium">{bazar.phone}</dd>
            </div>
          )}
          {bazar.email && (
            <div>
              <dt className="text-muted-foreground">Email del bazar</dt>
              <dd className="font-medium break-all">{bazar.email}</dd>
            </div>
          )}
          {bazar.address && (
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Dirección</dt>
              <dd className="font-medium">{bazar.address}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Logo — solo visible para ADMIN_BAZAR */}
      {user.role === "ADMIN_BAZAR" && (
        <div className="rounded-xl border p-4">
          <h2 className="mb-1 font-semibold">Logo del bazar</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Se muestra en el encabezado de la aplicación.
          </p>
          <LogoBazarForm logoUrl={bazar.logoUrl ?? null} />
        </div>
      )}
    </section>
  );
}
