"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingCart, Package, Wallet, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

// Navegación inferior tipo app (mobile-first): Inicio, Ventas, Productos, Caja, Más.
const items = [
  { href: "/app", label: "Inicio", icon: Home, exact: true },
  { href: "/app/ventas", label: "Ventas", icon: ShoppingCart },
  { href: "/app/productos", label: "Productos", icon: Package },
  { href: "/app/caja", label: "Caja", icon: Wallet },
  { href: "/app/banco", label: "Banco", icon: MoreHorizontal },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon, exact }) => {
          const activo = exact
            ? pathname === href
            : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
                activo ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
