import { z } from "zod";

// Payload del POS. OJO: es solo la forma; precios, stock, cliente y totales
// se recalculan y verifican SIEMPRE en el servidor contra la DB del bazar.
export const createVentaSchema = z
  .object({
    items: z
      .array(
        z.object({
          productId: z.string().min(1, "Producto inválido"),
          quantity: z
            .number({ message: "Cantidad inválida" })
            .positive("La cantidad debe ser mayor a 0")
            .max(999999, "Cantidad demasiado grande"),
        }),
      )
      .min(1, "La venta necesita al menos un producto"),
    paymentMethod: z.enum(["EFECTIVO", "TRANSFERENCIA", "FIADO"], {
      message: "Método de pago inválido",
    }),
    customerId: z.string().min(1).nullable().optional(),
    discount: z
      .number({ message: "Descuento inválido" })
      .nonnegative("El descuento no puede ser negativo")
      .max(999999999, "Descuento demasiado grande")
      .default(0),
    notes: z.string().trim().max(255).optional().or(z.literal("")),
  })
  .superRefine((datos, ctx) => {
    if (datos.paymentMethod === "FIADO" && !datos.customerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customerId"],
        message: "Una venta fiada necesita un cliente",
      });
    }
  });

export type CreateVentaInput = z.infer<typeof createVentaSchema>;

export const anularVentaSchema = z.object({
  ventaId: z.string().min(1),
  reason: z
    .string()
    .trim()
    .min(1, "El motivo de anulación es obligatorio")
    .max(255),
});

export type AnularVentaInput = z.infer<typeof anularVentaSchema>;
