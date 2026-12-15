import { describe, expect, it } from "vitest";
import { calcularSaldoCliente, esConsumidorFinal } from "./clientes-saldo";
import { createClientePosSchema } from "./validations/clientes";

describe("calcularSaldoCliente", () => {
  it("sin movimientos el saldo es 0", () => {
    expect(calcularSaldoCliente([]).toString()).toBe("0");
  });

  it("suma cargos y resta pagos y anulaciones", () => {
    const saldo = calcularSaldoCliente([
      { type: "CARGO_FIADO", amount: "1000" },
      { type: "CARGO_FIADO", amount: "500" },
      { type: "PAGO_FIADO", amount: "700" },
      { type: "ANULACION_FIADO", amount: "300" },
    ]);
    expect(saldo.toString()).toBe("500");
  });

  it("detecta al Consumidor Final sin importar mayúsculas", () => {
    expect(esConsumidorFinal("CONSUMIDOR FINAL")).toBe(true);
    expect(esConsumidorFinal("consumidor final")).toBe(true);
    expect(esConsumidorFinal("María Gómez")).toBe(false);
    expect(esConsumidorFinal(null)).toBe(false);
  });

  it("un pago mayor al cargo deja saldo a favor (negativo)", () => {
    const saldo = calcularSaldoCliente([
      { type: "CARGO_FIADO", amount: "100" },
      { type: "PAGO_FIADO", amount: "150" },
    ]);
    expect(saldo.toString()).toBe("-50");
  });
});

describe("createClientePosSchema (alta rápida en el POS)", () => {
  it("acepta cédula, nombre, apellido, celular, correo y dirección", () => {
    const r = createClientePosSchema.safeParse({
      documentId: "1712345678",
      nombre: "María",
      apellido: "Gómez",
      telefono: "0991234567",
      correo: "maria@email.com",
      direccion: "Calle 1 123",
    });
    expect(r.success).toBe(true);
  });

  it("exige nombre y celular, y valida el correo", () => {
    expect(
      createClientePosSchema.safeParse({ nombre: "Ana", telefono: "0991234567" }).success,
    ).toBe(true);
    expect(
      createClientePosSchema.safeParse({ nombre: "Ana" }).success,
    ).toBe(false);
    expect(
      createClientePosSchema.safeParse({
        nombre: "Ana",
        telefono: "0991234567",
        correo: "no-es-email",
      }).success,
    ).toBe(false);
  });
});
