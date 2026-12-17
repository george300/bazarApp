import { describe, expect, it } from "vitest";
import { createCompraSchema } from "./compras";

const compraValida = {
  supplierName: "Distribuidora Sur",
  date: "2026-12-13",
  paymentMethod: "EFECTIVO" as const,
  items: [{ productId: "prod-1", quantity: 12, unitCost: 850.5 }],
};

describe("createCompraSchema", () => {
  it("acepta una compra con producto existente", () => {
    expect(createCompraSchema.safeParse(compraValida).success).toBe(true);
  });

  it("acepta producto nuevo con nombre, SKU y precio de venta", () => {
    const r = createCompraSchema.safeParse({
      ...compraValida,
      items: [
        {
          quantity: 6,
          unitCost: 300,
          newName: "Alfajores x12",
          newSku: "alf-012",
          newSalePrice: 450,
        },
      ],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.items[0].newSku).toBe("ALF-012");
  });

  it("acepta producto nuevo sin SKU (se genera automático) pero exige precio de venta", () => {
    expect(
      createCompraSchema.safeParse({
        ...compraValida,
        items: [{ quantity: 1, unitCost: 10, newName: "Algo", newSalePrice: 20 }],
      }).success,
    ).toBe(true);
    expect(
      createCompraSchema.safeParse({
        ...compraValida,
        items: [{ quantity: 1, unitCost: 10, newName: "Algo" }],
      }).success,
    ).toBe(false);
  });

  it("exige proveedor (id de la lista o nombre escrito)", () => {
    const { supplierName: _s, ...sinProveedor } = compraValida;
    expect(createCompraSchema.safeParse(sinProveedor).success).toBe(false);
    expect(
      createCompraSchema.safeParse({ ...compraValida, supplierId: "sup-1", supplierName: "" })
        .success,
    ).toBe(true);
  });

  it("rechaza fechas inexistentes y cantidades/costos inválidos", () => {
    expect(
      createCompraSchema.safeParse({ ...compraValida, date: "2026-02-30" }).success,
    ).toBe(false);
    expect(
      createCompraSchema.safeParse({
        ...compraValida,
        items: [{ productId: "p1", quantity: 0, unitCost: 10 }],
      }).success,
    ).toBe(false);
    expect(
      createCompraSchema.safeParse({
        ...compraValida,
        items: [{ productId: "p1", quantity: 1, unitCost: -5 }],
      }).success,
    ).toBe(false);
  });

  it("rechaza el método FIADO para pagar una compra", () => {
    expect(
      createCompraSchema.safeParse({ ...compraValida, paymentMethod: "FIADO" }).success,
    ).toBe(false);
  });
});
