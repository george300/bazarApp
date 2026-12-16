"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  ShoppingCart,
  Package,
  ClipboardList,
  Truck,
  Users,
  Wallet,
  Landmark,
  BarChart3,
  PlusCircle,
  UserCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Navegación lateral para pantallas grandes (web/desktop).
// En móvil se usa la bottom-nav (ver BottomNav).
const grupos = [
  {
    titulo: "Principal",
    items: [
      { href: "/app", label: "Inicio", icon: Home, exact: true },
      { href: "/app/reportes", label: "Reportes", icon: BarChart3 },
    ],
  },
  {
    titulo: "Operación",
    items: [
      { href: "/app/ventas/nueva", label: "Nueva venta", icon: PlusCircle },
      { href: "/app/ventas", label: "Ventas", icon: ShoppingCart },
      { href: "/app/productos", label: "Productos", icon: Package },
      { href: "/app/compras", label: "Compras", icon: ClipboardList },
      { href: "/app/proveedores", label: "Proveedores", icon: Truck },
      { href: "/app/clientes", label: "Clientes", icon: Users },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { href: "/app/caja", label: "Caja", icon: Wallet },
      { href: "/app/banco", label: "Banco del barrio", icon: Landmark },
    ],
  },
  {
    titulo: "Cuenta",
    items: [
      { href: "/app/perfil", label: "Mi perfil", icon: UserCircle },
    ],
  },
];

export function TenantSidebar() {
  const pathname = usePathname();

  // Activo = el ítem MÁS específico que coincide. Así, en /app/ventas/nueva
  // queda marcado solo "Nueva venta" y no también "Ventas" (su prefijo).
  const activoHref = grupos
    .flatMap((grupo) => grupo.items)
    .filter((item) =>
      "exact" in item && item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto border-r bg-background p-4 lg:block">
      <nav className="flex flex-col gap-5">
        {grupos.map((grupo) => (
          <div key={grupo.titulo}>
            <p className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {grupo.titulo}
            </p>
            <ul className="mt-1.5 flex flex-col gap-0.5">
              {grupo.items.map(({ href, label, icon: Icon }) => {
                const activo = href === activoHref;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium",
                        activo
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground hover:bg-accent",
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
