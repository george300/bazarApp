import { z } from "zod";

// Monedas y zonas horarias ofrecidas en el alta de bazares.
// El valor guardado es libre en la DB; esta lista es la UI del MVP.
export const MONEDAS_BAZAR = [
  "ARS",
  "USD",
  "EUR",
  "MXN",
  "CLP",
  "COP",
  "PEN",
  "BRL",
  "UYU",
] as const;

export const ZONAS_HORARIAS_BAZAR = [
  "America/Argentina/Buenos_Aires",
  "America/Asuncion",
  "America/La_Paz",
  "America/Lima",
  "America/Santiago",
  "America/Montevideo",
  "America/Sao_Paulo",
  "America/Mexico_City",
  "America/Bogota",
  "America/Caracas",
  "Europe/Madrid",
  "UTC",
] as const;

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "El slug debe tener al menos 2 caracteres")
  .max(60, "El slug es demasiado largo")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "El slug solo puede tener minúsculas, números y guiones (ej: mi-bazar)",
  );

const datosBazarSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio").max(120),
  slug: slugSchema,
  address: z.string().trim().max(255).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Email inválido")
    .optional()
    .or(z.literal("")),
  // Logo por LINK externo (no se almacena el archivo en el servidor).
  logoUrl: z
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
  currency: z.enum(MONEDAS_BAZAR, { message: "Moneda no soportada" }),
  timezone: z.enum(ZONAS_HORARIAS_BAZAR, { message: "Zona horaria no soportada" }),
  // Cuota mensual de suscripción (la que habilita el acceso con los abonos).
  subscriptionFee: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Cuota inválida (ej: 10.00)"),
  subscriptionCurrency: z.enum(MONEDAS_BAZAR, {
    message: "Moneda de suscripción no soportada",
  }),
  subscriptionPeriodDays: z
    .string()
    .trim()
    .regex(/^\d+$/, "Días inválidos")
    .refine((v) => {
      const n = Number(v);
      return n >= 1 && n <= 3650;
    }, "Entre 1 y 3650 días"),
});

// Alta de bazar: datos del bazar + usuario ADMIN_BAZAR inicial.
// El logo viaja como File en el FormData y se valida aparte (ver actions).
export const createBazarSchema = datosBazarSchema.extend({
  adminName: z.string().trim().min(2, "El nombre del encargado es obligatorio").max(120),
  adminEmail: z.string().trim().toLowerCase().email("Email inválido"),
  adminPassword: z
    .string()
    .min(8, "La contraseña temporal debe tener al menos 8 caracteres"),
});

// Edición de un bazar existente (sin tocar usuarios).
export const updateBazarSchema = datosBazarSchema;

// Nuevo usuario dentro de un bazar: el rol lo fija el servidor
// (por ahora SUPERADMIN solo crea ADMIN_BAZAR). Nunca se confía en el rol del form.
export const createBazarUserSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio").max(120),
  email: z.string().trim().toLowerCase().email("Email inválido"),
  password: z.string().min(8, "La contraseña temporal debe tener al menos 8 caracteres"),
});

export type CreateBazarInput = z.infer<typeof createBazarSchema>;
export type UpdateBazarInput = z.infer<typeof updateBazarSchema>;
export type CreateBazarUserInput = z.infer<typeof createBazarUserSchema>;
