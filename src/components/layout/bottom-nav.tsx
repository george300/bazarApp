"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  ShoppingCart,
  Package,
  Wallet,
  MoreHorizontal,
  X,
  PlusCircle,
  ClipboardList,
  Truck,
  Users,
  Landmark,
  BarChart3,
  BellRing,
  ArrowLeftRight,
  Receipt,
  CalendarCheck,
  UserCircle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Barra inferior móvil: Inicio, Ventas, Productos, Caja y "Más".
// En "Más" viven el resto de módulos (Compras, Proveedores, Clientes, Banco,
// Reportes y accesos directos), para que en el celu no se pierda nada.
const itemsPrincipales = [
  { href: "/app", label: "Inicio", icon: Home, exact: true },
  { href: "/app/ventas", label: "Ventas", icon: ShoppingCart },
  { href: "/app/productos", label: "Productos", icon: Package },
  { href: "/app/caja", label: "Caja", icon: Wallet },
];

const itemsMas: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/app/ventas/nueva", label: "Nueva venta", icon: PlusCircle },
  { href: "/app/compras", label: "Compras", icon: ClipboardList },
  { href: "/app/proveedores", label: "Proveedores", icon: Truck },
  { href: "/app/clientes", label: "Clientes", icon: Users },
  { href: "/app/banco", label: "Banco", icon: Landmark },
  { href: "/app/reportes", label: "Reportes", icon: BarChart3 },
  { href: "/app/productos/alertas", label: "Stock bajo", icon: BellRing },
  { href: "/app/productos/movimientos", label: "Mov. inventario", icon: ArrowLeftRight },
  { href: "/app/caja/cierre", label: "Cierre de caja", icon: CalendarCheck },
  { href: "/app/caja/movimientos", label: "Mov. de caja", icon: Receipt },
  { href: "/app/perfil", label: "Mi perfil", icon: UserCircle },
];

export function BottomNav() {
  const pathname = usePathname();
  const [masAbierto, setMasAbierto] = useState(false);

  // Al cambiar de pantalla se cierra siempre el menú "Más"
  // (nadie queda con el panel tapando la barra inferior).
  useEffect(() => {
    setMasAbierto(false);
  }, [pathname]);

  // Activo = ruta más específica: si estás en /app/compras se marca "Más"
  // (no Inicio), y en /app/ventas/nueva se marca "Más" (no Ventas).
  const activoHref = [...itemsPrincipales, ...itemsMas]
    .filter((item) =>
      "exact" in item && item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const rutaEnMas =
    activoHref !== undefined &&
    itemsMas.some((item) => item.href === activoHref);

  return (
    <>
      {masAbierto && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50 lg:hidden"
            onClick={() => setMasAbierto(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-0 bottom-0 z-[60] max-h-[75dvh] overflow-y-auto rounded-t-2xl border-t bg-background pb-[env(safe-area-inset-bottom)] shadow-lg lg:hidden">
            <div className="flex items-center justify-between px-4 pt-4 pb-1">
              <h2 className="font-semibold">Más módulos</h2>
              <button
                type="button"
                onClick={() => setMasAbierto(false)}
                className="rounded-full border p-1.5"
                aria-label="Cerrar menú"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 p-4">
              {itemsMas.map(({ href, label, icon: Icon }) => {
                const activo =
                  pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMasAbierto(false)}
                    className="flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center text-[11px] font-medium"
                  >
                    <span
                      className={cn(
                        "rounded-full p-2",
                        activo ? "bg-primary text-primary-foreground" : "bg-muted",
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    {label}
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-50 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {itemsPrincipales.map(({ href, label, icon: Icon }) => {
            const activo = href === activoHref;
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
          <button
            type="button"
            aria-expanded={masAbierto}
            onClick={() => setMasAbierto((v) => !v)}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
              rutaEnMas || masAbierto ? "text-primary" : "text-muted-foreground",
            )}
          >
            <MoreHorizontal className="h-5 w-5" />
            Más
          </button>
        </div>
      </nav>
    </>
  );
}
