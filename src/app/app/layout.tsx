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
// El header muestra SIEMPRE el nombre del bazar del usuario logueado.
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
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 py-3 lg:px-6">
          <div className="min-w-0">
            <p className="truncate font-bold">{bazar.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user.name} · {user.role === "ADMIN_BAZAR" ? "Admin" : "Empleado"} ·{" "}
              {bazar.currency}
            </p>
          </div>
          <LogoutButton />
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
