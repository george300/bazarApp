import type { NextAuthConfig } from "next-auth";
import { NextResponse } from "next/server";
import { destinoSiNoAutorizado } from "./authz";

/**
 * Config compatible con Edge: NO importa Prisma ni bcrypt.
 * La usa el middleware. El provider real (Credentials + bcrypt + DB)
 * se agrega en auth.ts, que corre en Node.
 */
export const authConfig = {
  // Detrás de Nginx/PM2 en el VPS el host llega por el proxy; también aplica
  // a la instancia del middleware. En producción se define AUTH_URL con el dominio real.
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  providers: [], // los providers reales se suman en auth.ts
  callbacks: {
    // Al iniciar sesión, el usuario trae id/role/bazarId: quedan dentro del JWT.
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.bazarId = user.bazarId;
      }
      return token;
    },
    // Exponer role + bazarId en la sesión del servidor/cliente.
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id ?? "";
        session.user.role = token.role ?? "EMPLEADO";
        session.user.bazarId = token.bazarId ?? null;
      }
      return session;
    },
    // Guard de rutas /admin y /app (ver destinoSiNoAutorizado).
    async authorized({ auth, request }) {
      const destino = destinoSiNoAutorizado(
        request.nextUrl.pathname,
        auth?.user ?? null,
      );
      if (destino) {
        return NextResponse.redirect(new URL(destino, request.nextUrl));
      }
      return true;
    },
  },
} satisfies NextAuthConfig;
