import { describe, expect, it } from "vitest";
import { conBazarId, destinoSiNoAutorizado } from "./authz";

const superadmin = { role: "SUPERADMIN" as const, bazarId: null };
const adminBazar = { role: "ADMIN_BAZAR" as const, bazarId: "bazar-a" };
const empleado = { role: "EMPLEADO" as const, bazarId: "bazar-a" };

describe("destinoSiNoAutorizado (middleware)", () => {
  it("sin sesión manda a /login en /admin y en /app", () => {
    expect(destinoSiNoAutorizado("/admin", null)).toBe("/login");
    expect(destinoSiNoAutorizado("/app", undefined)).toBe("/login");
  });

  it("SUPERADMIN: /admin permitido, /app rebota a /admin", () => {
    expect(destinoSiNoAutorizado("/admin/bazares", superadmin)).toBeNull();
    expect(destinoSiNoAutorizado("/app", superadmin)).toBe("/admin");
  });

  it("ADMIN_BAZAR y EMPLEADO: /app permitido, /admin rebota a /app", () => {
    expect(destinoSiNoAutorizado("/app/ventas", adminBazar)).toBeNull();
    expect(destinoSiNoAutorizado("/app/ventas", empleado)).toBeNull();
    expect(destinoSiNoAutorizado("/admin", adminBazar)).toBe("/app");
    expect(destinoSiNoAutorizado("/admin", empleado)).toBe("/app");
  });

  it("usuario de bazar sin bazarId en el token → /login", () => {
    expect(
      destinoSiNoAutorizado("/app", { role: "EMPLEADO", bazarId: null }),
    ).toBe("/login");
  });

  it("rutas fuera de /admin y /app no se tocan", () => {
    expect(destinoSiNoAutorizado("/login", null)).toBeNull();
    expect(destinoSiNoAutorizado("/", null)).toBeNull();
  });
});

describe("conBazarId (aislamiento multi-tenant)", () => {
  it("inyecta el bazarId de la sesión", () => {
    expect(conBazarId("bazar-a", { isActive: true })).toEqual({
      isActive: true,
      bazarId: "bazar-a",
    });
  });

  it("un bazarId enviado por el cliente NO puede pisar al de la sesión", () => {
    expect(conBazarId("bazar-a", { bazarId: "bazar-b", isActive: true })).toEqual({
      isActive: true,
      bazarId: "bazar-a",
    });
  });
});
