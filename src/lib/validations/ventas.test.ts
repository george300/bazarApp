import { describe, expect, it } from "vitest";
import { createVentaSchema } from "./ventas";
import { pagoFiadoSchema } from "./clientes";

const item = { productId: "prod-1", quantity: 2 };

describe("createVentaSchema", () => {
  it("acepta una venta en efectivo o transferencia sin cliente", () => {
    expect(
      createVentaSchema.safeParse({ items: [item], paymentMethod: "EFECTIVO" }).success,
    ).toBe(true);
    expect(
      createVentaSchema.safeParse({
        items: [item],
        paymentMethod: "TRANSFERENCIA",
        discount: 100,
      }).success,
    ).toBe(true);
  });

  it("una venta FIADO exige cliente", () => {
    expect(
      createVentaSchema.safeParse({ items: [item], paymentMethod: "FIADO" }).success,
    ).toBe(false);
    expect(
      createVentaSchema.safeParse({
        items: [item],
        paymentMethod: "FIADO",
        customerId: "cli-1",
      }).success,
    ).toBe(true);
  });

  it("rechaza ventas sin ítems, cantidades no positivas y descuentos negativos", () => {
    expect(
      createVentaSchema.safeParse({ items: [], paymentMethod: "EFECTIVO" }).success,
    ).toBe(false);
    expect(
      createVentaSchema.safeParse({
        items: [{ productId: "p1", quantity: 0 }],
        paymentMethod: "EFECTIVO",
      }).success,
    ).toBe(false);
    expect(
      createVentaSchema.safeParse({
        items: [item],
        paymentMethod: "EFECTIVO",
        discount: -10,
      }).success,
    ).toBe(false);
  });
});

describe("pagoFiadoSchema", () => {
  it("acepta pagos en efectivo/transferencia con monto válido", () => {
    expect(
      pagoFiadoSchema.safeParse({ monto: "1500.50", paymentMethod: "EFECTIVO" }).success,
    ).toBe(true);
  });

  it("rechaza método FIADO para cobrar una deuda y montos inválidos", () => {
    expect(
      pagoFiadoSchema.safeParse({ monto: "100", paymentMethod: "FIADO" }).success,
    ).toBe(false);
    expect(
      pagoFiadoSchema.safeParse({ monto: "0,50", paymentMethod: "EFECTIVO" }).success,
    ).toBe(false);
  });
});
