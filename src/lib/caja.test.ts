import { describe, expect, it } from "vitest";
import {
  esCategoriaSistema,
  fechaHoyEnZona,
  rangoDiaEnZona,
  rangoMesEnZona,
  resumirMovimientosDia,
  saldoBanco,
  saldoEfectivoAcumulado,
} from "./caja";

describe("fechas por zona horaria del bazar", () => {
  it("Buenos Aires (UTC-3): la medianoche local es 03:00Z", () => {
    const { desde, hasta } = rangoDiaEnZona(
      "2026-12-13",
      "America/Argentina/Buenos_Aires",
    );
    expect(desde.toISOString()).toBe("2026-12-13T03:00:00.000Z");
    expect(hasta.toISOString()).toBe("2026-12-14T03:00:00.000Z");
  });

  it("el rango de mes respeta diciembre→enero", () => {
    const { desde, hasta } = rangoMesEnZona(
      "2026-12",
      "America/Argentina/Buenos_Aires",
    );
    expect(desde.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(hasta.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });

  it("fechaHoyEnZona devuelve AAAA-MM-DD", () => {
    expect(fechaHoyEnZona("America/Argentina/Buenos_Aires")).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect(fechaHoyEnZona("UTC")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("resumirMovimientosDia (cierre de caja)", () => {
  it("separa ventas netas, otros ingresos y gastos, y calcula el esperado", () => {
    const resumen = resumirMovimientosDia(
      [
        { type: "INGRESO", amount: "1000", referenceType: "VENTA" },
        { type: "INGRESO", amount: "500", referenceType: "VENTA" },
        { type: "EGRESO", amount: "200", referenceType: "ANULACION_VENTA" },
        { type: "INGRESO", amount: "300", referenceType: "PAGO_FIADO" },
        { type: "EGRESO", amount: "150", referenceType: "COMPRA" },
        { type: "EGRESO", amount: "50", referenceType: "MANUAL" },
      ],
      "100",
    );
    expect(resumen.ventasEfectivoNeto.toString()).toBe("1300");
    expect(resumen.otrosIngresos.toString()).toBe("300");
    expect(resumen.gastos.toString()).toBe("200");
    expect(resumen.efectivoEsperado.toString()).toBe("1500");
  });
});

describe("saldos", () => {
  it("el saldo de caja solo cuenta efectivo (no transferencias)", () => {
    const saldo = saldoEfectivoAcumulado([
      { type: "INGRESO", amount: "1000", paymentMethod: "EFECTIVO" },
      { type: "INGRESO", amount: "5000", paymentMethod: "TRANSFERENCIA" },
      { type: "EGRESO", amount: "300", paymentMethod: "EFECTIVO" },
      { type: "EGRESO", amount: "999", paymentMethod: null },
    ]);
    expect(saldo.toString()).toBe("700");
  });

  it("el saldo del banco es depósitos menos retiros", () => {
    const saldo = saldoBanco([
      { type: "DEPOSITO", amount: "2000" },
      { type: "RETIRO", amount: "500" },
      { type: "DEPOSITO", amount: "250" },
    ]);
    expect(saldo.toString()).toBe("1750");
  });
});

describe("categorías del sistema", () => {
  it("detecta los nombres reservados sin importar mayúsculas", () => {
    expect(esCategoriaSistema("Ventas")).toBe(true);
    expect(esCategoriaSistema(" ventas ")).toBe(true);
    expect(esCategoriaSistema("Cobro fiado")).toBe(true);
    expect(esCategoriaSistema("Gastos generales")).toBe(false);
  });
});
