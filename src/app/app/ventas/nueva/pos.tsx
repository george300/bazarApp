"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatearCantidad, formatearMoneda } from "@/lib/format";
import { buscarProductosPOS, createVenta, type ProductoPosDTO } from "@/server/actions/ventas";
import { buscarClientesPOS, type ClientePosDTO } from "@/server/actions/clientes";
import { BarcodeScanner } from "@/components/layout/barcode-scanner";
import { ClienteRapidoPos } from "./cliente-rapido";
import type { ActionResult } from "@/server/actions/bazares";

type MetodoPago = "EFECTIVO" | "TRANSFERENCIA" | "FIADO";

const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

interface BorradorPos {
  version: 1;
  items: { producto: ProductoPosDTO; cantidad: number }[];
  cliente: ClientePosDTO | null;
  metodo: MetodoPago;
  descuentoTexto: string;
}

/**
 * POS (mobile-first, dos columnas en web): buscar producto, armar carrito, cobrar.
 * - El borrador se guarda en sessionStorage por bazar: si cambiás de pantalla
 *   y volvés, el carrito sigue ahí. Se limpia al confirmar o con "Nueva venta".
 * - Sin cliente elegido, la venta va a CONSUMIDOR FINAL (por defecto).
 * - Los precios y el stock de la pantalla son orientativos: al confirmar,
 *   el servidor recalcula todo contra la DB de este bazar.
 */
export function PosForm({
  moneda,
  bazarId,
  consumidorFinal,
}: {
  moneda: string;
  bazarId: string;
  consumidorFinal: ClientePosDTO;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const claveBorrador = `bazar-pos:${bazarId}`;

  const [busqueda, setBusqueda] = useState("");
  const [productos, setProductos] = useState<ProductoPosDTO[]>([]);
  const [carrito, setCarrito] = useState<Map<string, number>>(new Map());
  const [sugerencia, setSugerencia] = useState<Map<string, ProductoPosDTO>>(new Map());

  const [clientes, setClientes] = useState<ClientePosDTO[]>([]);
  const [clienteSel, setClienteSel] = useState<ClientePosDTO | null>(consumidorFinal);
  const [busquedaCliente, setBusquedaCliente] = useState("");

  const [metodo, setMetodo] = useState<MetodoPago>("EFECTIVO");
  const [descuentoTexto, setDescuentoTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [borradorCargado, setBorradorCargado] = useState(false);

  const esConsumidorFinal = clienteSel?.id === consumidorFinal.id;

  // --- Persistencia del borrador (sessionStorage por pestaña/bazar) ---
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(claveBorrador);
      if (raw) {
        const borrador = JSON.parse(raw) as BorradorPos;
        if (borrador.version === 1 && Array.isArray(borrador.items)) {
          const nuevoCarrito = new Map<string, number>();
          const nuevasSugerencias = new Map<string, ProductoPosDTO>();
          for (const item of borrador.items) {
            if (item.producto && item.cantidad > 0) {
              nuevoCarrito.set(item.producto.id, item.cantidad);
              nuevasSugerencias.set(item.producto.id, item.producto);
            }
          }
          setCarrito(nuevoCarrito);
          setSugerencia(nuevasSugerencias);
          if (borrador.cliente) setClienteSel(borrador.cliente);
          if (
            borrador.metodo === "EFECTIVO" ||
            borrador.metodo === "TRANSFERENCIA" ||
            borrador.metodo === "FIADO"
          ) {
            setMetodo(borrador.metodo);
          }
          setDescuentoTexto(borrador.descuentoTexto ?? "");
        }
      }
    } catch {
      // Borrador corrupto: se arranca de cero.
    }
    setBorradorCargado(true);
    // Solo al montar: el consumidor por defecto viene por prop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!borradorCargado) return;
    try {
      const esDefault =
        carrito.size === 0 &&
        clienteSel?.id === consumidorFinal.id &&
        metodo === "EFECTIVO" &&
        descuentoTexto === "";
      if (esDefault) {
        sessionStorage.removeItem(claveBorrador);
        return;
      }
      const borrador: BorradorPos = {
        version: 1,
        items: [...carrito.entries()]
          .map(([id, cantidad]) => {
            const producto = sugerencia.get(id);
            return producto ? { producto, cantidad } : null;
          })
          .filter((x): x is { producto: ProductoPosDTO; cantidad: number } => x !== null),
        cliente: clienteSel,
        metodo,
        descuentoTexto,
      };
      sessionStorage.setItem(claveBorrador, JSON.stringify(borrador));
    } catch {
      // sessionStorage no disponible: el POS sigue sin persistencia.
    }
  }, [
    borradorCargado,
    claveBorrador,
    carrito,
    sugerencia,
    clienteSel,
    consumidorFinal.id,
    metodo,
    descuentoTexto,
  ]);

  function vaciarVenta() {
    setCarrito(new Map());
    setSugerencia(new Map());
    setClienteSel(consumidorFinal);
    setMetodo("EFECTIVO");
    setDescuentoTexto("");
    setBusqueda("");
    setBusquedaCliente("");
    setClientes([]);
    setError(null);
    setMostrarConfirmacion(false);
    try {
      sessionStorage.removeItem(claveBorrador);
    } catch {
      // sin persistencia: no pasa nada
    }
  }

  // Búsqueda de productos con debounce corto (nombre / SKU / código de barras).
  const timerProd = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timerProd.current) clearTimeout(timerProd.current);
    timerProd.current = setTimeout(async () => {
      const res = await buscarProductosPOS(busqueda);
      setProductos(res);
    }, 200);
    return () => {
      if (timerProd.current) clearTimeout(timerProd.current);
    };
  }, [busqueda]);

  // Búsqueda de clientes para asociar la venta (y el fiado).
  const timerCli = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timerCli.current) clearTimeout(timerCli.current);
    timerCli.current = setTimeout(async () => {
      const res = await buscarClientesPOS(busquedaCliente);
      setClientes(res);
    }, 250);
    return () => {
      if (timerCli.current) clearTimeout(timerCli.current);
    };
  }, [busquedaCliente]);

  const descuento = Number.parseFloat(descuentoTexto.replace(",", ".")) || 0;

  const { subtotal, total } = useMemo(() => {
    let sub = 0;
    for (const [id, cant] of carrito) {
      const p = sugerencia.get(id);
      if (p) sub += Number(p.salePrice) * cant;
    }
    return { subtotal: sub, total: Math.max(0, sub - descuento) };
  }, [carrito, sugerencia, descuento]);

  function agregar(p: ProductoPosDTO) {
    setError(null);
    setCarrito((prev) => {
      const actual = prev.get(p.id) ?? 0;
      if (actual + 1 > Number(p.stock)) return prev;
      const next = new Map(prev);
      next.set(p.id, actual + 1);
      return next;
    });
    setSugerencia((prev) => new Map(prev).set(p.id, p));
  }

  function fijarCantidad(id: string, cant: number) {
    setCarrito((prev) => {
      const next = new Map(prev);
      const p = sugerencia.get(id);
      const max = p ? Number(p.stock) : Number.MAX_SAFE_INTEGER;
      if (!Number.isFinite(cant) || cant <= 0) next.delete(id);
      else next.set(id, Math.min(cant, max));
      return next;
    });
  }

  function confirmar() {
    setError(null);
    if (carrito.size === 0) {
      setError("Agregá al menos un producto.");
      return;
    }
    if (metodo === "FIADO" && esConsumidorFinal) {
      setError("Una venta fiada necesita un cliente real. Elegí o creá un cliente.");
      return;
    }

    iniciar(async () => {
      const res: ActionResult<{ ventaId: string; ticketNumber: number }> = await createVenta({
        items: [...carrito.entries()].map(([productId, quantity]) => ({ productId, quantity })),
        paymentMethod: metodo,
        customerId: clienteSel?.id ?? consumidorFinal.id,
        discount: descuento,
        notes: "",
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }
      vaciarVenta();
      if (res.data?.ventaId) {
        router.push(`/app/ventas/${res.data.ventaId}`);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive lg:col-span-2">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between lg:col-span-2">
        <p className="text-sm text-muted-foreground">
          Cliente por defecto: <strong>CONSUMIDOR FINAL</strong>
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setMostrarConfirmacion(true)}
        >
          Nueva venta
        </Button>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="pos-busqueda" className="text-sm font-medium">
              Buscar producto (nombre, SKU o código de barras)
            </label>
            <BarcodeScanner onDetected={(codigo) => setBusqueda(codigo)} />
          </div>
          <Input
            id="pos-busqueda"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Ej: galletitas, GAL-001, 779…"
            autoComplete="off"
          />
          <ul className="flex flex-col gap-1.5">
            {productos.map((p) => {
              const enCarrito = carrito.get(p.id) ?? 0;
              const sinStock = Number(p.stock) <= 0;
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.sku} · stock {formatearCantidad(p.stock)} {p.unit}
                    </span>
                  </span>
                  <span className="text-sm font-semibold">{formatearMoneda(p.salePrice, moneda)}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant={enCarrito > 0 ? "secondary" : "default"}
                    disabled={sinStock}
                    onClick={() => agregar(p)}
                  >
                    {sinStock ? "Sin stock" : enCarrito > 0 ? `+ (${enCarrito})` : "Agregar"}
                  </Button>
                </li>
              );
            })}
            {productos.length === 0 && (
              <li className="rounded-lg border p-3 text-sm text-muted-foreground">
                Sin productos para esa búsqueda.
              </li>
            )}
          </ul>
        </section>

        {carrito.size > 0 && (
          <section className="flex flex-col gap-2 rounded-lg border p-3">
            <h2 className="font-semibold">Carrito</h2>
            <ul className="flex flex-col gap-2">
              {[...carrito.entries()].map(([id, cant]) => {
                const p = sugerencia.get(id);
                if (!p) return null;
                return (
                  <li key={id} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <button
                      type="button"
                      className="h-8 w-8 rounded border"
                      onClick={() => fijarCantidad(id, cant - 1)}
                      aria-label="Quitar uno"
                    >
                      −
                    </button>
                    <span className="w-8 text-center font-medium">{cant}</span>
                    <button
                      type="button"
                      className="h-8 w-8 rounded border"
                      onClick={() => fijarCantidad(id, cant + 1)}
                      aria-label="Agregar uno"
                    >
                      +
                    </button>
                    <span className="w-24 text-right font-semibold">
                      {formatearMoneda(Number(p.salePrice) * cant, moneda)}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center justify-between gap-3">
              <label htmlFor="pos-descuento" className="text-sm text-muted-foreground">
                Descuento
              </label>
              <Input
                id="pos-descuento"
                inputMode="decimal"
                value={descuentoTexto}
                onChange={(e) => setDescuentoTexto(e.target.value)}
                placeholder="0"
                className="max-w-36"
              />
            </div>

            <dl className="flex flex-col gap-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd>{formatearMoneda(subtotal, moneda)}</dd>
              </div>
              {descuento > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Descuento</dt>
                  <dd>−{formatearMoneda(descuento, moneda)}</dd>
                </div>
              )}
              <div className="flex justify-between text-base font-bold">
                <dt>Total</dt>
                <dd>{formatearMoneda(total, moneda)}</dd>
              </div>
            </dl>
          </section>
        )}
      </div>

      <section className="flex flex-col gap-3 rounded-lg border p-3 lg:sticky lg:top-24">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pos-metodo" className="text-sm font-medium">Método de pago</label>
          <select
            id="pos-metodo"
            value={metodo}
            onChange={(e) => setMetodo(e.target.value as MetodoPago)}
            className={claseSelect}
          >
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
            <option value="FIADO">Fiado (cuenta corriente)</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="pos-cliente-busqueda" className="text-sm font-medium">
            Cliente {metodo === "FIADO" ? "(obligatorio y real para fiado)" : "(por defecto: Consumidor Final)"}
          </label>
          {clienteSel ? (
            <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
              <span>
                <strong>{clienteSel.name}</strong>
                {esConsumidorFinal && (
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    por defecto
                  </span>
                )}
                {Number(clienteSel.balance) > 0 && (
                  <span className="ml-2 text-destructive">
                    debe {formatearMoneda(clienteSel.balance, moneda)}
                  </span>
                )}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setClienteSel(null)}
              >
                Cambiar
              </Button>
            </div>
          ) : (
            <>
              <Input
                id="pos-cliente-busqueda"
                value={busquedaCliente}
                onChange={(e) => setBusquedaCliente(e.target.value)}
                placeholder="Buscar por nombre o teléfono…"
                autoComplete="off"
              />
              <ul className="flex flex-col gap-1">
                {clientes.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm hover:bg-accent"
                      onClick={() => setClienteSel(c)}
                    >
                      <span>{c.name}</span>
                      {Number(c.balance) > 0 && (
                        <span className="text-destructive">
                          debe {formatearMoneda(c.balance, moneda)}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setClienteSel(consumidorFinal)}
                >
                  Usar Consumidor Final
                </Button>
                <ClienteRapidoPos
                  onCreated={(c) => {
                    setClienteSel(c);
                    setBusquedaCliente("");
                  }}
                />
              </div>
            </>
          )}
        </div>

        <Button type="button" size="lg" disabled={pendiente || carrito.size === 0} onClick={confirmar} className="w-full">
          {pendiente ? "Confirmando…" : `Cobrar ${formatearMoneda(total, moneda)}`}
        </Button>
      </section>

      {mostrarConfirmacion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Nueva venta"
        >
          <div className="w-full max-w-sm rounded-2xl bg-background p-4">
            <h2 className="text-lg font-bold">¿Nueva venta?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Se vacía el carrito actual (productos, cliente, método y descuento)
              y se empieza una venta nueva con Consumidor Final.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMostrarConfirmacion(false)}
              >
                Cancelar
              </Button>
              <Button type="button" variant="destructive" onClick={vaciarVenta}>
                Sí, vaciar y empezar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
