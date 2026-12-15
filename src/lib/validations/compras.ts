import { z } from "zod";

// Payload de una compra. El total, el stock y los precios finales se verifican
// y calculan SIEMPRE en el servidor (la UI solo muestra el total estimado).
export const createCompraSchema = z
  .object({
    // Proveedor existente (id) o nombre libre (snapshot en la compra).
    supplierId: z.string().min(1).nullable().optional(),
    supplierName: z.string().trim().max(160).optional().or(z.literal("")),
    // Fecha de la compra (YYYY-MM-DD, mediodía UTC en la action para no correr de día).
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (AAAA-MM-DD)")
      .refine((valor) => {
        const [a, m, d] = valor.split("-").map(Number);
        const fecha = new Date(Date.UTC(a, m - 1, d));
        return (
          fecha.getUTCFullYear() === a &&
          fecha.getUTCMonth() === m - 1 &&
          fecha.getUTCDate() === d
        );
      }, "Fecha inexistente"),
    paymentMethod: z.enum(["EFECTIVO", "TRANSFERENCIA"], {
      message: "Método de pago inválido",
    }),
    notes: z.string().trim().max(255).optional().or(z.literal("")),
    items: z
      .array(
        z.object({
          productId: z.string().min(1).nullable().optional(),
          quantity: z
            .number({ message: "Cantidad inválida" })
            .positive("La cantidad debe ser mayor a 0")
            .max(999999, "Cantidad demasiado grande"),
          unitCost: z
            .number({ message: "Costo inválido" })
            .nonnegative("El costo no puede ser negativo")
            .max(999999999, "Costo demasiado grande"),
          // Alta de producto nuevo junto con la compra (si no hay productId).
          newName: z.string().trim().max(160).optional().or(z.literal("")),
          newSku: z
            .string()
            .trim()
            .toUpperCase()
            .max(64)
            .regex(/^[A-Z0-9][A-Z0-9-_]*$/, "SKU inválido")
            .optional()
            .or(z.literal("")),
          newSalePrice: z
            .number({ message: "Precio de venta inválido" })
            .nonnegative("El precio de venta no puede ser negativo")
            .max(999999999, "Precio demasiado grande")
            .optional(),
          newCategory: z.string().trim().max(80).optional().or(z.literal("")),
        }),
      )
      .min(1, "La compra necesita al menos un producto"),
  })
  .superRefine((datos, ctx) => {
    if (!datos.supplierId && !datos.supplierName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["supplierName"],
        message: "Indicá el proveedor (elegilo de la lista o escribí el nombre)",
      });
    }
    datos.items.forEach((item, i) => {
      if (!item.productId) {
        if (!item.newName) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["items", i, "newName"],
            message: "Nombre del producto nuevo obligatorio",
          });
        }
        if (!item.newSku) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["items", i, "newSku"],
            message: "SKU del producto nuevo obligatorio",
          });
        }
        if (item.newSalePrice === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["items", i, "newSalePrice"],
            message: "Precio de venta del producto nuevo obligatorio",
          });
        }
      }
    });
  });

export type CreateCompraInput = z.infer<typeof createCompraSchema>;

export const anularCompraSchema = z.object({
  compraId: z.string().min(1),
  reason: z
    .string()
    .trim()
    .min(1, "El motivo de anulación es obligatorio")
    .max(255),
});

export type AnularCompraInput = z.infer<typeof anularCompraSchema>;

// ---------- Proveedores ----------

const datosProveedorSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio").max(160),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Email inválido")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(255).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const createProveedorSchema = datosProveedorSchema;
export const updateProveedorSchema = datosProveedorSchema;

export type CreateProveedorInput = z.infer<typeof createProveedorSchema>;
export type UpdateProveedorInput = z.infer<typeof updateProveedorSchema>;
