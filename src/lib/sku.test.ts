import { describe, expect, it } from "vitest";
import { generarSkuAleatorio } from "./sku";

describe("generarSkuAleatorio", () => {
  it("genera códigos de 8 caracteres alfanuméricos sin confusos", () => {
    for (let i = 0; i < 200; i++) {
      const sku = generarSkuAleatorio();
      expect(sku).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    }
  });

  it("no repite en una muestra grande", () => {
    const vistos = new Set(Array.from({ length: 1000 }, () => generarSkuAleatorio()));
    expect(vistos.size).toBe(1000);
  });
});
