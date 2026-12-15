import { z } from "zod";
import { esCategoriaSistema } from "@/lib/caja";

const montoSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Monto inválido (ej: 1500.50)");

const fechaSchema = z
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
  }, "Fecha inexistente");

// Movimiento manual de caja (ingreso extra o egreso/gasto).
export const createMovimientoCajaSchema = z.object({
  tipo: z.enum(["INGRESO", "EGRESO"], { message: "Tipo inválido" }),
  categoryId: z.string().min(1).nullable().optional(),
  monto: montoSchema,
  descripcion: z
    .string()
    .trim()
    .min(1, "La descripción es obligatoria")
    .max(255),
  paymentMethod: z.enum(["EFECTIVO", "TRANSFERENCIA"], {
    message: "Método inválido",
  }),
  fecha: fechaSchema,
});

// Categoría manual configurable por bazar (no puede usar nombres del sistema).
export const createCategoriaSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre es obligatorio")
    .max(80)
    .refine((v) => !esCategoriaSistema(v), {
      message: "Ese nombre lo usa el sistema (ventas, compras, fiado…). Elegí otro.",
    }),
  tipo: z.enum(["INGRESO", "EGRESO"], { message: "Tipo inválido" }),
});

// Cierre de caja diario: fecha del día y arqueo contado.
export const cerrarCajaSchema = z.object({
  fecha: fechaSchema,
  montoContado: montoSchema,
});

// Banco del barrio: depósito o retiro de la libreta.
export const createBancoMovimientoSchema = z.object({
  tipo: z.enum(["DEPOSITO", "RETIRO"], { message: "Tipo inválido" }),
  monto: montoSchema,
  fecha: fechaSchema,
  concepto: z.string().trim().max(255).optional().or(z.literal("")),
  referencia: z.string().trim().max(80).optional().or(z.literal("")),
});

export type CreateMovimientoCajaInput = z.infer<typeof createMovimientoCajaSchema>;
export type CreateCategoriaInput = z.infer<typeof createCategoriaSchema>;
export type CerrarCajaInput = z.infer<typeof cerrarCajaSchema>;
export type CreateBancoMovimientoInput = z.infer<typeof createBancoMovimientoSchema>;
