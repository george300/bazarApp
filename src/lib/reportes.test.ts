import { describe, expect, it } from "vitest";
import {
  escaparCampoCSV,
  montoParaCSV,
  serieVentasDiarias,
} from "./reportes";

const TZ = "America/Argentina/Buenos_Aires"; // UTC-3

describe("serieVentasDiarias", () => {
  it("agrupa por día en la zona del bazar y rellena días vacíos con 0", () => {
    const serie = serieVentasDiarias(
      [
        // 2026-12-13 15:00Z = 12:00 en Buenos Aires del 13
        { createdAt: "2026-12-13T15:00:00Z", total: "1000", status: "COMPLETADA" },
        { createdAt: "2026-12-13T18:00:00Z", total: "500", status: "COMPLETADA" },
        // 2026-12-12 01:00Z = 22:00 del 11 en Buenos Aires (día anterior local)
        { createdAt: "2026-12-12T01:00:00Z", total: "700", status: "COMPLETADA" },
        // Anulada: no cuenta
        { createdAt: "2026-12-13T16:00:00Z", total: "9999", status: "ANULADA" },
      ],
      TZ,
      3,
      "2026-12-13",
    );

    expect(serie.map((p) => p.fecha)).toEqual([
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    expect(serie[0].monto).toBe("700");
    expect(serie[1].monto).toBe("0");
    expect(serie[2].monto).toBe("1500");
    expect(serie[2].cantidad).toBe(2);
  });
});

describe("CSV", () => {
  it("escapa campos con ;, comillas o saltos", () => {
    expect(escaparCampoCSV("texto;con punto")).toBe('"texto;con punto"');
    expect(escaparCampoCSV('dijo "hola"')).toBe('"dijo ""hola"""');
    expect(escaparCampoCSV("simple")).toBe("simple");
  });

  it("formatea montos con coma decimal", () => {
    expect(montoParaCSV("1234.5")).toBe("1234,50");
    expect(montoParaCSV("-300")).toBe("-300,00");
  });
});
