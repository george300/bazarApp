import type { DefaultSession } from "next-auth";

// Rol de la plataforma. Se replica como string literal para poder usarlo
// también en el middleware (Edge), sin importar el enum de Prisma ahí.
export type AppRole = "SUPERADMIN" | "ADMIN_BAZAR" | "EMPLEADO";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email?: string | null;
      name?: string | null;
      role: AppRole;
      bazarId: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    role: AppRole;
    bazarId: string | null;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: AppRole;
    bazarId?: string | null;
  }
}
