import { z } from "zod";

const datosClienteSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio").max(160),
  documentId: z.string().trim().max(20).optional().or(z.literal("")),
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
  // Límite de fiado: vacío = sin límite; si viene, debe ser monto válido.
  creditLimit: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Límite inválido (ej: 50000.50)")
    .optional()
    .or(z.literal("")),
});

export const createClienteSchema = datosClienteSchema;
export const updateClienteSchema = datosClienteSchema;

export const pagoFiadoSchema = z.object({
  monto: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Monto inválido (ej: 1500.50)"),
  paymentMethod: z.enum(["EFECTIVO", "TRANSFERENCIA"], {
    message: "Método de pago inválido",
  }),
  notes: z.string().trim().max(255).optional().or(z.literal("")),
});

// Alta rápida desde el POS (cualquier rol del bazar, porque es parte de vender).
export const createClientePosSchema = z.object({
  documentId: z
    .string()
    .trim()
    .max(20, "La cédula es demasiado larga")
    .optional()
    .or(z.literal("")),
  nombre: z.string().trim().min(2, "El nombre es obligatorio").max(80),
  apellido: z.string().trim().max(80).optional().or(z.literal("")),
  telefono: z
    .string()
    .trim()
    .min(6, "El celular es obligatorio")
    .max(40),
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .email("Correo inválido")
    .optional()
    .or(z.literal("")),
  direccion: z.string().trim().max(255).optional().or(z.literal("")),
});

export type CreateClienteInput = z.infer<typeof createClienteSchema>;
export type CreateClientePosInput = z.infer<typeof createClientePosSchema>;
export type UpdateClienteInput = z.infer<typeof updateClienteSchema>;
export type PagoFiadoInput = z.infer<typeof pagoFiadoSchema>;
