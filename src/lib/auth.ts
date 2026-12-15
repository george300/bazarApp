import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { authConfig } from "./auth.config";
import { loginSchema } from "./validations/auth";
import { limitadorLogin } from "./rate-limit";

/**
 * Auth.js completo (Node): credenciales email + contraseña contra la DB.
 * Sesión JWT con role + bazarId embebidos.
 * Rate limiting del login: 5 intentos fallidos por IP+email en 15 minutos
 * (en memoria; la app corre en un solo proceso PM2).
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // Deploy en VPS detrás de Nginx/PM2: el host llega por el proxy.
  // En producción igual se define AUTH_URL/NEXTAUTH_URL con el dominio real.
  trustHost: true,
  session: {
    strategy: "jwt",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;

        const ip =
          request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ??
          request?.headers?.get("x-real-ip") ??
          "sin-ip";
        const claveRateLimit = `${ip}:${email}`;
        if (limitadorLogin.estaBloqueado(claveRateLimit)) return null;

        const user = await prisma.user.findUnique({
          where: { email },
        });
        if (!user || !user.isActive) {
          limitadorLogin.registrarFallo(claveRateLimit);
          return null;
        }

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) {
          limitadorLogin.registrarFallo(claveRateLimit);
          return null;
        }
        limitadorLogin.registrarExito(claveRateLimit);

        // Registro de último login (best-effort: no bloquear el acceso si falla).
        await prisma.user
          .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
          .catch(() => undefined);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          bazarId: user.bazarId,
        };
      },
    }),
  ],
});
