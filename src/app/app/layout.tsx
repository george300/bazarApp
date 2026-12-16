import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getCurrentBazar,
  SinBazarError,
  BazarSuspendidoError,
  SuscripcionVencidaError,
} from "@/lib/tenant";
import { BottomNav } from "@/components/layout/bottom-nav";
import { TenantSidebar } from "@/components/layout/tenant-sidebar";
import { LogoutButton } from "@/components/layout/logout-button";

// Layout del TENANT: todo /app pasa por getCurrentBazar().
// El header muestra el logo del bazar (si existe) y su nombre.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let bazar, user;
  try {
    ({ bazar, user } = await getCurrentBazar());
  } catch (e) {
    if (e instanceof SinBazarError) redirect("/login");
    if (e instanceof BazarSuspendidoError) redirect("/bazar-suspendido");
    if (e instanceof SuscripcionVencidaError) redirect("/suscripcion-vencida");
    throw e;
  }

  return (
    <div className="min-h-dvh pb-20 lg:pb-0">
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 py-3 lg:px-6">
          {/* Logo + nombre del bazar */}
          <Link href="/app" className="flex min-w-0 items-center gap-2.5">
            {bazar.logoUrl ? (
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border bg-muted">
                <Image
                  src={bazar.logoUrl}
                  alt={`Logo de ${bazar.name}`}
                  fill
                  className="object-contain p-0.5"
                  sizes="36px"
                />
              </div>
            ) : null}
            <div className="min-w-0">
              <p className="truncate font-bold leading-tight">{bazar.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {user.name} · {user.role === "ADMIN_BAZAR" ? "Admin" : "Empleado"}
              </p>
            </div>
          </Link>

          {/* Acciones del header */}
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/app/perfil"
              className="hidden rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-accent sm:block"
            >
              Mi perfil
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="flex">
        <TenantSidebar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl px-4 py-4 lg:px-6 lg:py-6">
            {children}
          </div>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
