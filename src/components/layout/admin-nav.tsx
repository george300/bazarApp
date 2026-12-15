"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Store,
  Users,
  CreditCard,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Navegación de la plataforma: lateral en web (md+), barra inferior en móvil.
// Activo = el ítem más específico que coincide con la ruta.
const items = [
  { href: "/admin", label: "Panel", labelCorto: "Panel", icon: LayoutDashboard, exact: true },
  { href: "/admin/bazares", label: "Bazares", labelCorto: "Bazares", icon: Store },
  { href: "/admin/usuarios", label: "Usuarios", labelCorto: "Usuarios", icon: Users },
  { href: "/admin/suscripciones", label: "Suscripciones y abonos", labelCorto: "Abonos", icon: CreditCard },
  { href: "/admin/auditoria", label: "Auditoría", labelCorto: "Auditoría", icon: ScrollText },
];

function hrefActivo(pathname: string): string | undefined {
  return items
    .filter((item) =>
      "exact" in item && item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export function AdminSidebar() {
  const pathname = usePathname();
  const activo = hrefActivo(pathname);

  return (
    <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto border-r bg-background p-4 md:block">
      <nav className="flex flex-col gap-0.5">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium",
              href === activo
                ? "bg-primary text-primary-foreground"
                : "text-foreground hover:bg-accent",
            )}
          >
            <Icon className="h-5 w-5 shrink-0" />
            {label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

export function AdminBottomNav() {
  const pathname = usePathname();
  const activo = hrefActivo(pathname);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, labelCorto: label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
              href === activo ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="h-5 w-5" />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
