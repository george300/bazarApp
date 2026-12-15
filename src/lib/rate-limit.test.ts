import { describe, expect, it } from "vitest";
import { crearLimitadorLogin } from "./rate-limit";

describe("limitador de login", () => {
  it("bloquea después de 5 fallos dentro de la ventana", () => {
    const limitador = crearLimitadorLogin({ maxIntentos: 5, ventanaMs: 60_000 });
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) limitador.registrarFallo("1.2.3.4:a@b.com", t0 + i);
    expect(limitador.estaBloqueado("1.2.3.4:a@b.com", t0 + 10)).toBe(false);

    limitador.registrarFallo("1.2.3.4:a@b.com", t0 + 11);
    expect(limitador.estaBloqueado("1.2.3.4:a@b.com", t0 + 12)).toBe(true);
  });

  it("la ventana vencida vuelve a permitir intentos", () => {
    const limitador = crearLimitadorLogin({ maxIntentos: 2, ventanaMs: 1_000 });
    limitador.registrarFallo("ip:mail", 0);
    limitador.registrarFallo("ip:mail", 100);
    expect(limitador.estaBloqueado("ip:mail", 200)).toBe(true);
    expect(limitador.estaBloqueado("ip:mail", 1_500)).toBe(false);
  });

  it("un login exitoso limpia el contador y otras claves no se afectan", () => {
    const limitador = crearLimitadorLogin({ maxIntentos: 2, ventanaMs: 60_000 });
    limitador.registrarFallo("ip:a", 0);
    limitador.registrarFallo("ip:a", 1);
    limitador.registrarExito("ip:a");
    expect(limitador.estaBloqueado("ip:a", 2)).toBe(false);

    limitador.registrarFallo("ip:b", 0);
    limitador.registrarFallo("ip:b", 1);
    expect(limitador.estaBloqueado("ip:b", 2)).toBe(true);
    expect(limitador.estaBloqueado("ip:a", 2)).toBe(false);
  });
});
