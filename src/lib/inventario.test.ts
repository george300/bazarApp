import { describe, expect, it } from "vitest";
import { Decimal } from "@prisma/client/runtime/library";
import {
  calcularNuevoStock,
  cantidadDelMovimiento,
  esStockBajo,
} from "./inventario";

describe("calcularNuevoStock", () => {
  it("ENTRADA suma y SALIDA resta", () => {
    expect(calcularNuevoStock(10, "ENTRADA", 5).toString()).toBe("15");
    expect(calcularNuevoStock(10, "SALIDA", 4).toString()).toBe("6");
  });

  it("AJUSTE reemplaza por el conteo nuevo", () => {
    expect(calcularNuevoStock(10, "AJUSTE", 7).toString()).toBe("7");
    expect(calcularNuevoStock(10, "AJUSTE", 0).toString()).toBe("0");
  });

  it("SALIDA mayor al stock disponible lanza error", () => {
    expect(() => calcularNuevoStock(3, "SALIDA", 4)).toThrow(
      "Stock insuficiente",
    );
  });

  it("trabaja con decimales sin error de float", () => {
    expect(calcularNuevoStock("0.1", "ENTRADA", "0.2").toString()).toBe("0.3");
  });
});

describe("cantidadDelMovimiento", () => {
  it("para un ajuste guarda el tamaño absoluto de la corrección", () => {
    expect(cantidadDelMovimiento(10, "AJUSTE", 7, 7).toString()).toBe("3");
    expect(cantidadDelMovimiento(10, "AJUSTE", 12, 12).toString()).toBe("2");
  });
});

describe("esStockBajo", () => {
  it("es true cuando stock <= mínimo, false cuando está por encima", () => {
    expect(esStockBajo(new Decimal(5), new Decimal(5))).toBe(true);
    expect(esStockBajo(4, 5)).toBe(true);
    expect(esStockBajo(6, 5)).toBe(false);
  });
});
