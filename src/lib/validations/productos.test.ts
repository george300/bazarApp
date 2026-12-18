import { describe, expect, it } from "vitest";
import {
  ajusteInventarioSchema,
  createProductoSchema,
  updateProductoSchema,
} from "./productos";

const productoValido = {
  name: "Galletitas dulces 400g",
  sku: "gal-001",
  barcode: "7790001000017",
  category: "Almacén",
  description: "",
  purchasePrice: "850.50",
  salePrice: "1200",
  minStock: "5",
  unit: "unidad",
  stock: "24",
};

describe("createProductoSchema", () => {
  it("acepta un alta válida y normaliza el SKU a mayúsculas", () => {
    const r = createProductoSchema.safeParse(productoValido);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.sku).toBe("GAL-001");
  });

  it("rechaza precios/cantidades con formato inválido", () => {
    expect(
      createProductoSchema.safeParse({ ...productoValido, salePrice: "-5" }).success,
    ).toBe(false);
    expect(
      createProductoSchema.safeParse({ ...productoValido, stock: "1,5" }).success,
    ).toBe(false);
    expect(
      createProductoSchema.safeParse({ ...productoValido, purchasePrice: "10.999" })
        .success,
    ).toBe(false);
  });

  it("acepta imagen por link http(s) y rechaza protocolos raros", () => {
    expect(
      createProductoSchema.safeParse({
        ...productoValido,
        imageUrl: "https://ejemplo.com/foto.jpg",
      }).success,
    ).toBe(true);
    expect(
      createProductoSchema.safeParse({
        ...productoValido,
        imageUrl: "ftp://ejemplo.com/foto.jpg",
      }).success,
    ).toBe(false);
    expect(
      createProductoSchema.safeParse({ ...productoValido, imageUrl: "no-url" }).success,
    ).toBe(false);
  });

  it("rechaza SKU con espacios o símbolos, pero acepta vacío (auto-generado)", () => {
    expect(
      createProductoSchema.safeParse({ ...productoValido, sku: "GAL 001" }).success,
    ).toBe(false);
    expect(
      createProductoSchema.safeParse({ ...productoValido, sku: "" }).success,
    ).toBe(true);
  });
});

describe("updateProductoSchema", () => {
  it("no requiere stock inicial (el stock solo cambia vía ajuste)", () => {
    const { stock: _stock, ...sinStock } = productoValido;
    expect(updateProductoSchema.safeParse(sinStock).success).toBe(true);
  });
});

describe("ajusteInventarioSchema", () => {
  it("acepta ENTRADA/SALIDA/AJUSTE con cantidad válida", () => {
    for (const tipo of ["ENTRADA", "SALIDA", "AJUSTE"]) {
      expect(
        ajusteInventarioSchema.safeParse({ tipo, cantidad: "3", reason: "merma" })
          .success,
        tipo,
      ).toBe(true);
    }
  });

  it("rechaza tipos inexistentes y cantidades negativas", () => {
    expect(
      ajusteInventarioSchema.safeParse({ tipo: "ROBO", cantidad: "3" }).success,
    ).toBe(false);
    expect(
      ajusteInventarioSchema.safeParse({ tipo: "SALIDA", cantidad: "-1" }).success,
    ).toBe(false);
  });
});
