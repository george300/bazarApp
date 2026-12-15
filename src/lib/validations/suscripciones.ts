import { z } from "zod";

// Registro de un abono/pago de la cuota de suscripción (SUPERADMIN).
export const registrarAbonoSchema = z.object({
  monto: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Monto inválido (ej: 10.00)"),
  dias: z
    .string()
    .trim()
    .regex(/^\d+$/, "Días inválidos")
    .refine((v) => {
      const n = Number(v);
      return n >= 1 && n <= 3650;
    }, "Entre 1 y 3650 días"),
  metodo: z.enum(["EFECTIVO", "TRANSFERENCIA", "OTRO"], {
    message: "Método inválido",
  }),
  fecha: z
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
  referencia: z.string().trim().max(80).optional().or(z.literal("")),
  notas: z.string().trim().max(255).optional().or(z.literal("")),
});

export type RegistrarAbonoInput = z.infer<typeof registrarAbonoSchema>;

// Usuario de plataforma (alta/edición por el SUPERADMIN).
// Regla del servidor: SUPERADMIN va sin bazar; ADMIN_BAZAR/EMPLEADO con bazar.
export const usuarioPlataformaSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio").max(120),
  email: z.string().trim().toLowerCase().email("Email inválido"),
  role: z.enum(["SUPERADMIN", "ADMIN_BAZAR", "EMPLEADO"], {
    message: "Rol inválido",
  }),
  bazarId: z.string().trim().optional().or(z.literal("")),
});

export const createUsuarioPlataformaSchema = usuarioPlataformaSchema.extend({
  password: z
    .string()
    .min(8, "La contraseña temporal debe tener al menos 8 caracteres"),
});

export const resetPasswordSchema = z.object({
  password: z
    .string()
    .min(8, "La contraseña temporal debe tener al menos 8 caracteres"),
});

export type UsuarioPlataformaInput = z.infer<typeof usuarioPlataformaSchema>;
