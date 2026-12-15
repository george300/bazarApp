import { redirect } from "next/navigation";
import Link from "next/link";
import { getPlatformAdmin, SinPermisoError } from "@/lib/tenant";
import { LogoutButton } from "@/components/layout/logout-button";
import { AdminBottomNav, AdminSidebar } from "@/components/layout/admin-nav";

// Panel de la PLATAFORMA: solo SUPERADMIN (lo garantiza getPlatformAdmin).
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    ({ user } = await getPlatformAdmin());
  } catch (e) {
    if (e instanceof SinPermisoError) redirect("/login");
    throw e;
  }

  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 py-3 lg:px-6">
          <div>
            <Link href="/admin" className="font-bold">
              Mi Bazar · Plataforma
            </Link>
            <p className="text-xs text-muted-foreground">
              {user.name} ({user.email})
            </p>
          </div>
          <LogoutButton />
        </div>
      </header>

      <div className="flex">
        <AdminSidebar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-6">{children}</div>
        </main>
      </div>

      <AdminBottomNav />
    </div>
  );
}
