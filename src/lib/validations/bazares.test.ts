import { describe, expect, it } from "vitest";
import {
  createBazarSchema,
  createBazarUserSchema,
} from "./bazares";

const bazarValido = {
  name: "Bazar Don Pepe",
  slug: "don-pepe",
  address: "Calle 1 123",
  phone: "1122334455",
  email: "contacto@donpepe.local",
  currency: "ARS",
  timezone: "America/Argentina/Buenos_Aires",
  subscriptionFee: "10",
  subscriptionCurrency: "USD",
  subscriptionPeriodDays: "30",
  adminName: "Pepe",
  adminEmail: "pepe@donpepe.local",
  adminPassword: "clave-temporal-123",
};

describe("createBazarSchema", () => {
  it("acepta un alta válida", () => {
    expect(createBazarSchema.safeParse(bazarValido).success).toBe(true);
  });

  it("rechaza slugs con mayúsculas, espacios o guiones inválidos", () => {
    for (const slug of ["Don Pepe", "don_pepe", "-donpepe", "don--pepe", "don pepe"]) {
      expect(
        createBazarSchema.safeParse({ ...bazarValido, slug }).success,
        slug,
      ).toBe(false);
    }
  });

  it("rechaza moneda o zona horaria fuera de la lista", () => {
    expect(
      createBazarSchema.safeParse({ ...bazarValido, currency: "BTC" }).success,
    ).toBe(false);
    expect(
      createBazarSchema.safeParse({ ...bazarValido, timezone: "Marte/Olympus" })
        .success,
    ).toBe(false);
  });

  it("rechaza contraseña temporal corta y email inválido", () => {
    expect(
      createBazarSchema.safeParse({ ...bazarValido, adminPassword: "corta" }).success,
    ).toBe(false);
    expect(
      createBazarSchema.safeParse({ ...bazarValido, adminEmail: "no-es-email" })
        .success,
    ).toBe(false);
  });
});

describe("createBazarUserSchema", () => {
  it("valida nombre, email y contraseña del nuevo usuario", () => {
    expect(
      createBazarUserSchema.safeParse({
        name: "María",
        email: "maria@donpepe.local",
        password: "clave-temporal-123",
      }).success,
    ).toBe(true);
    expect(
      createBazarUserSchema.safeParse({
        name: "M",
        email: "maria@donpepe.local",
        password: "clave-temporal-123",
      }).success,
    ).toBe(false);
  });
});
