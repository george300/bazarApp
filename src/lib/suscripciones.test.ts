import { describe, expect, it } from "vitest";
import {
  aplicarAbonoDias,
  estadoSuscripcion,
  sumarMesesISO,
  tieneAccesoPorSuscripcion,
} from "./suscripciones";

describe("aplicarAbonoDias", () => {
  it("15 días desde el pago: vence 14 días después", () => {
    const r = aplicarAbonoDias({
      paidThroughISO: null,
      fechaPagoISO: "2026-12-13",
      dias: 15,
    });
    expect(r.paidThroughISO).toBe("2026-12-27");
    expect(r.diasCubiertos).toBe(15);
  });

  it("30 días desde el pago", () => {
    const r = aplicarAbonoDias({
      paidThroughISO: null,
      fechaPagoISO: "2026-12-13",
      dias: 30,
    });
    expect(r.paidThroughISO).toBe("2027-01-11");
  });

  it("prepagando con cobertura vigente, continúa al día siguiente", () => {
    const r = aplicarAbonoDias({
      paidThroughISO: "2026-12-27",
      fechaPagoISO: "2026-12-20",
      dias: 15,
    });
    expect(r.paidThroughISO).toBe("2027-01-11");
  });

  it("con la cobertura vencida, arranca el día del pago (sin regalar el hueco)", () => {
    const r = aplicarAbonoDias({
      paidThroughISO: "2026-12-01",
      fechaPagoISO: "2026-12-13",
      dias: 15,
    });
    expect(r.paidThroughISO).toBe("2026-12-27");
  });

  it("días inválidos no mueven la caducidad", () => {
    expect(
      aplicarAbonoDias({ paidThroughISO: "2026-12-01", fechaPagoISO: "2026-12-13", dias: 0 })
        .paidThroughISO,
    ).toBe("2026-12-01");
  });
});

describe("estadoSuscripcion", () => {
  it("vigente, por vencer, en prueba y vencida", () => {
    const ahora = new Date("2026-12-13T12:00:00Z");
    expect(
      estadoSuscripcion({ paidThrough: "2027-01-12", trialEndsAt: null }, "2026-12-13", ahora).estado,
    ).toBe("VIGENTE");
    expect(
      estadoSuscripcion({ paidThrough: "2026-12-16", trialEndsAt: null }, "2026-12-13", ahora).estado,
    ).toBe("POR_VENCER");
    expect(
      estadoSuscripcion(
        { paidThrough: null, trialEndsAt: new Date("2027-01-01T00:00:00Z") },
        "2026-12-13",
        ahora,
      ).estado,
    ).toBe("EN_PRUEBA");
    expect(
      estadoSuscripcion({ paidThrough: "2026-12-01", trialEndsAt: null }, "2026-12-13", ahora).estado,
    ).toBe("VENCIDA");
  });

  it("tieneAccesoPorSuscripcion refleja el estado", () => {
    const ahora = new Date("2026-12-13T12:00:00Z");
    expect(
      tieneAccesoPorSuscripcion({ paidThrough: "2026-12-31", trialEndsAt: null }, "2026-12-13", ahora),
    ).toBe(true);
    expect(
      tieneAccesoPorSuscripcion({ paidThrough: null, trialEndsAt: null }, "2026-12-13", ahora),
    ).toBe(false);
  });
});

describe("sumarMesesISO", () => {
  it("clampea fin de mes", () => {
    expect(sumarMesesISO("2026-01-31", 1)).toBe("2026-02-28");
    expect(sumarMesesISO("2026-12-13", 1)).toBe("2027-01-13");
  });
});
