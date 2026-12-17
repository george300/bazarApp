"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createProducto,
  updateProducto,
} from "@/server/actions/productos";
import type { ActionResult } from "@/server/actions/bazares";

export interface ValoresProductoForm {
  name: string;
  sku: string;
  barcode: string;
  category: string;
  description: string;
  purchasePrice: string;
  salePrice: string;
  stock?: string;
  minStock: string;
  unit: string;
}

const claseLabel = "text-sm font-medium";

function ErrorCampo({ mensaje }: { mensaje: string | undefined }) {
  if (!mensaje) return null;
  return <p className="text-sm text-destructive">{mensaje}</p>;
}

/** Alta/edición de producto. El stock solo se carga al crear; después cambia
 * únicamente con el ajuste de inventario (queda en el log de movimientos). */
export function ProductoForm({
  modo,
  productoId,
  valores,
  categorias,
}: {
  modo: "crear" | "editar";
  productoId?: string;
  valores: ValoresProductoForm;
  categorias: string[];
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ActionResult<unknown> | null>(null);
  const errores = resultado && !resultado.ok ? resultado.fieldErrors : undefined;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    iniciar(async () => {
      const res =
        modo === "crear"
          ? await createProducto(formData)
          : await updateProducto(productoId as string, formData);
      setResultado(res);
      if (!res.ok) return;

      if (modo === "crear" && res.data && typeof res.data === "object" && "productoId" in res.data) {
        router.push(`/app/productos/${(res.data as { productoId: string }).productoId}`);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {resultado && !resultado.ok && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {resultado.error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="name" className={claseLabel}>Nombre *</label>
          <Input id="name" name="name" required defaultValue={valores.name} placeholder="Galletitas dulces 400g" />
          <ErrorCampo mensaje={errores?.name?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="sku" className={claseLabel}>SKU (opcional)</label>
          <Input id="sku" name="sku" defaultValue={valores.sku} placeholder="Opcional: se genera solo" />
          <ErrorCampo mensaje={errores?.sku?.[0]} />
          <p className="text-xs text-muted-foreground">
            Código interno único del bazar. Si lo dejás vacío, se genera uno automático.
            {modo === "editar" ? " Vacío conserva el actual." : ""}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="barcode" className={claseLabel}>Código de barras</label>
          <Input id="barcode" name="barcode" inputMode="numeric" defaultValue={valores.barcode} placeholder="779…" />
          <ErrorCampo mensaje={errores?.barcode?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="category" className={claseLabel}>Categoría</label>
          <Input id="category" name="category" list="categorias-bazar" defaultValue={valores.category} placeholder="Almacén" />
          <datalist id="categorias-bazar">
            {categorias.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <ErrorCampo mensaje={errores?.category?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="unit" className={claseLabel}>Unidad</label>
          <Input id="unit" name="unit" defaultValue={valores.unit} placeholder="unidad" />
          <ErrorCampo mensaje={errores?.unit?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="purchasePrice" className={claseLabel}>Precio de compra *</label>
          <Input id="purchasePrice" name="purchasePrice" required inputMode="decimal" defaultValue={valores.purchasePrice} placeholder="850.50" />
          <ErrorCampo mensaje={errores?.purchasePrice?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="salePrice" className={claseLabel}>Precio de venta *</label>
          <Input id="salePrice" name="salePrice" required inputMode="decimal" defaultValue={valores.salePrice} placeholder="1200" />
          <ErrorCampo mensaje={errores?.salePrice?.[0]} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="minStock" className={claseLabel}>Stock mínimo (alerta)</label>
          <Input id="minStock" name="minStock" required inputMode="decimal" defaultValue={valores.minStock} placeholder="5" />
          <ErrorCampo mensaje={errores?.minStock?.[0]} />
        </div>
        {modo === "crear" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="stock" className={claseLabel}>Stock inicial</label>
            <Input id="stock" name="stock" required inputMode="decimal" defaultValue={valores.stock ?? "0"} placeholder="0" />
            <ErrorCampo mensaje={errores?.stock?.[0]} />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="image" className={claseLabel}>Foto (PNG, JPG o WebP · hasta 2 MB)</label>
          <Input id="image" name="image" type="file" accept="image/png,image/jpeg,image/webp" />
          <ErrorCampo mensaje={errores?.image?.[0]} />
          {modo === "editar" && (
            <p className="text-xs text-muted-foreground">Si elegís una foto nueva, reemplaza la actual.</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="description" className={claseLabel}>Notas</label>
          <Input id="description" name="description" defaultValue={valores.description} placeholder="Opcional…" />
          <ErrorCampo mensaje={errores?.description?.[0]} />
        </div>
      </div>

      <div>
        <Button type="submit" size="lg" disabled={pendiente}>
          {pendiente ? "Guardando…" : modo === "crear" ? "Crear producto" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
