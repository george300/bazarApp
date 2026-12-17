"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatearMoneda } from "@/lib/format";
import { createCompra } from "@/server/actions/compras";
import type { ActionResult } from "@/server/actions/bazares";

interface ProveedorOpcion {
  id: string;
  name: string;
}

interface ProductoOpcion {
  id: string;
  name: string;
  sku: string;
  stock: string;
}

interface FilaItem {
  clave: number;
  modo: "existente" | "nuevo";
  productId: string;
  quantity: string;
  unitCost: string;
  newName: string;
  newSku: string;
  newSalePrice: string;
  newCategory: string;
}

const claseLabel = "text-sm font-medium";
const claseSelect =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

function filaInicial(clave: number): FilaItem {
  return {
    clave,
    modo: "existente",
    productId: "",
    quantity: "",
    unitCost: "",
    newName: "",
    newSku: "",
    newSalePrice: "",
    newCategory: "",
  };
}

function numero(texto: string): number {
  const n = Number.parseFloat(texto.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Alta de compra: proveedor (de la lista o nombre libre), fecha, método de
 * pago e ítems con productos existentes o nuevos. Al confirmar se suma el
 * stock y se registra el egreso de caja (lo hace la Server Action).
 */
export function CompraForm({
  proveedores,
  productos,
  moneda,
}: {
  proveedores: ProveedorOpcion[];
  productos: ProductoOpcion[];
  moneda: string;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [proveedorId, setProveedorId] = useState("");
  const [proveedorNombre, setProveedorNombre] = useState("");
  const [fecha, setFecha] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [metodo, setMetodo] = useState<"EFECTIVO" | "TRANSFERENCIA">("EFECTIVO");
  const [notas, setNotas] = useState("");
  const [filas, setFilas] = useState<FilaItem[]>([filaInicial(1)]);

  const total = useMemo(
    () =>
      filas.reduce(
        (acc, f) => acc + numero(f.quantity) * numero(f.unitCost),
        0,
      ),
    [filas],
  );

  function actualizarFila(clave: number, cambios: Partial<FilaItem>) {
    setFilas((prev) =>
      prev.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)),
    );
  }

  function confirmar() {
    setError(null);
    iniciar(async () => {
      const res: ActionResult<{ compraId: string }> = await createCompra({
        supplierId: proveedorId || null,
        supplierName: proveedorNombre,
        date: fecha,
        paymentMethod: metodo,
        notes: notas,
        items: filas.map((f) => ({
          productId: f.modo === "existente" ? f.productId || null : null,
          quantity: numero(f.quantity),
          unitCost: numero(f.unitCost),
          ...(f.modo === "nuevo"
            ? {
                newName: f.newName,
                newSku: f.newSku,
                newSalePrice: numero(f.newSalePrice),
                newCategory: f.newCategory,
              }
            : {}),
        })),
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.data?.compraId) {
        router.push(`/app/compras/${res.data.compraId}`);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <section className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="compra-proveedor-sel" className={claseLabel}>Proveedor de la lista</label>
          <select
            id="compra-proveedor-sel"
            value={proveedorId}
            onChange={(e) => setProveedorId(e.target.value)}
            className={claseSelect}
          >
            <option value="">— Escribo el nombre abajo —</option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="compra-proveedor-nombre" className={claseLabel}>
            Nombre del proveedor {proveedorId ? "" : "*"}
          </label>
          <Input
            id="compra-proveedor-nombre"
            value={proveedorNombre}
            onChange={(e) => setProveedorNombre(e.target.value)}
            disabled={proveedorId !== ""}
            placeholder={proveedorId ? "Se usa el proveedor de la lista" : "Ej: Distribuidora Sur"}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="compra-fecha" className={claseLabel}>Fecha *</label>
          <Input id="compra-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="compra-metodo" className={claseLabel}>Pago</label>
          <select
            id="compra-metodo"
            value={metodo}
            onChange={(e) => setMetodo(e.target.value as "EFECTIVO" | "TRANSFERENCIA")}
            className={claseSelect}
          >
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="compra-notas" className={claseLabel}>Notas</label>
          <Input id="compra-notas" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional…" />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Productos que ingresan</h2>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              setFilas((prev) => [...prev, filaInicial(Math.max(...prev.map((f) => f.clave)) + 1)])
            }
          >
            + Agregar ítem
          </Button>
        </div>

        {filas.map((fila, indice) => (
          <fieldset key={fila.clave} className="flex flex-col gap-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Ítem {indice + 1}</legend>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={fila.modo === "existente" ? "default" : "outline"}
                onClick={() => actualizarFila(fila.clave, { modo: "existente" })}
              >
                Producto existente
              </Button>
              <Button
                type="button"
                size="sm"
                variant={fila.modo === "nuevo" ? "default" : "outline"}
                onClick={() => actualizarFila(fila.clave, { modo: "nuevo" })}
              >
                Producto nuevo
              </Button>
            </div>

            {fila.modo === "existente" ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`item-prod-${fila.clave}`} className={claseLabel}>Producto *</label>
                <select
                  id={`item-prod-${fila.clave}`}
                  value={fila.productId}
                  onChange={(e) => actualizarFila(fila.clave, { productId: e.target.value })}
                  className={claseSelect}
                >
                  <option value="">— Elegí un producto —</option>
                  {productos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) · stock {p.stock}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`item-nombre-${fila.clave}`} className={claseLabel}>Nombre *</label>
                  <Input
                    id={`item-nombre-${fila.clave}`}
                    value={fila.newName}
                    onChange={(e) => actualizarFila(fila.clave, { newName: e.target.value })}
                    placeholder="Nombre del producto"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`item-sku-${fila.clave}`} className={claseLabel}>SKU (opcional)</label>
                  <Input
                    id={`item-sku-${fila.clave}`}
                    value={fila.newSku}
                    onChange={(e) => actualizarFila(fila.clave, { newSku: e.target.value })}
                    placeholder="Opcional: se genera solo"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`item-precio-${fila.clave}`} className={claseLabel}>Precio de venta *</label>
                  <Input
                    id={`item-precio-${fila.clave}`}
                    inputMode="decimal"
                    value={fila.newSalePrice}
                    onChange={(e) => actualizarFila(fila.clave, { newSalePrice: e.target.value })}
                    placeholder="0"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`item-cat-${fila.clave}`} className={claseLabel}>Categoría</label>
                  <Input
                    id={`item-cat-${fila.clave}`}
                    value={fila.newCategory}
                    onChange={(e) => actualizarFila(fila.clave, { newCategory: e.target.value })}
                    placeholder="General"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`item-cant-${fila.clave}`} className={claseLabel}>Cantidad *</label>
                <Input
                  id={`item-cant-${fila.clave}`}
                  inputMode="decimal"
                  value={fila.quantity}
                  onChange={(e) => actualizarFila(fila.clave, { quantity: e.target.value })}
                  placeholder="0"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`item-costo-${fila.clave}`} className={claseLabel}>Costo unitario *</label>
                <Input
                  id={`item-costo-${fila.clave}`}
                  inputMode="decimal"
                  value={fila.unitCost}
                  onChange={(e) => actualizarFila(fila.clave, { unitCost: e.target.value })}
                  placeholder="0"
                />
              </div>
              <div className="flex flex-col justify-end pb-2 text-sm">
                <span className="text-muted-foreground">Subtotal&nbsp;</span>
                <span className="font-semibold">
                  {formatearMoneda(numero(fila.quantity) * numero(fila.unitCost), moneda)}
                </span>
              </div>
            </div>

            {filas.length > 1 && (
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setFilas((prev) => prev.filter((f) => f.clave !== fila.clave))}
                >
                  Quitar ítem
                </Button>
              </div>
            )}
          </fieldset>
        ))}
      </section>

      <div className="flex items-center justify-between rounded-lg border p-3">
        <span className="text-sm text-muted-foreground">Total de la compra (egreso)</span>
        <span className="text-lg font-bold">{formatearMoneda(total, moneda)}</span>
      </div>

      <Button type="button" size="lg" disabled={pendiente} onClick={confirmar} className="w-full">
        {pendiente ? "Registrando…" : "Registrar compra e ingresar stock"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Al confirmar: sube el stock de cada producto y se registra el egreso en caja.
      </p>
    </div>
  );
}
