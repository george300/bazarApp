import { z } from "zod";

// Los números llegan como texto del formulario: se validan como string
// numérico (punto decimal) y recién en la action pasan a Decimal.
const precioSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Precio inválido (ej: 1500.50)");

const cantidadSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,3})?$/, "Cantidad inválida (ej: 10 o 2.5)");

// SKU opcional: si viene vacío, el servidor genera uno automático único.
const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(64)
  .regex(
    /^[A-Z0-9][A-Z0-9-_]*$/,
    "El SKU solo puede tener letras, números, guiones y guion bajo",
  )
  .optional()
  .or(z.literal(""));

const datosProductoSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio").max(160),
  sku: skuSchema,
  barcode: z.string().trim().max(64).optional().or(z.literal("")),
  category: z.string().trim().max(80).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  purchasePrice: precioSchema,
  salePrice: precioSchema,
  minStock: cantidadSchema,
  unit: z.string().trim().max(30).optional().or(z.literal("")),
  // Imagen por LINK externo (no se almacena el archivo en el servidor).
  imageUrl: z
    .string()
    .trim()
    .max(2048)
    .url("URL de imagen inválida")
    .refine(
      (v) => v.startsWith("http://") || v.startsWith("https://"),
      "La URL debe empezar con http:// o https://",
    )
    .optional()
    .or(z.literal("")),
});

// Alta: incluye stock inicial (si es > 0 se registra un StockMovement ENTRADA).
export const createProductoSchema = datosProductoSchema.extend({
  stock: cantidadSchema,
});

// Edición: el stock NO se edita acá (solo vía ajuste de inventario con motivo).
export const updateProductoSchema = datosProductoSchema;

export const ajusteInventarioSchema = z.object({
  tipo: z.enum(["ENTRADA", "SALIDA", "AJUSTE"], {
    message: "Tipo de movimiento inválido",
  }),
  // ENTRADA/SALIDA: cantidad a mover. AJUSTE: stock contado nuevo.
  cantidad: cantidadSchema,
  reason: z.string().trim().max(255).optional().or(z.literal("")),
});

export type CreateProductoInput = z.infer<typeof createProductoSchema>;
export type UpdateProductoInput = z.infer<typeof updateProductoSchema>;
export type AjusteInventarioInput = z.infer<typeof ajusteInventarioSchema>;
