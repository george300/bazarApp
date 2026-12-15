import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

// Guard de rutas protegidas. Corre en Edge: solo lee el JWT (role + bazarId).
// La verificación contra DB (bazar activo, usuario activo) ocurre en el
// layout de /app y en cada Server Action vía getCurrentBazar().
export default NextAuth(authConfig).auth;

export const config = {
  matcher: ["/admin/:path*", "/app/:path*"],
};
