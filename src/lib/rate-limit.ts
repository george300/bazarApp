/**
 * Rate limiting simple en memoria (ventana fija) para el login.
 * La app corre en UN proceso (PM2 instances=1 en el puerto 3003),
 * así que el contador alcanza. Si algún día hay varias réplicas,
 * esto debe ir a la DB o a Redis.
 */
export interface LimitadorLogin {
  estaBloqueado(clave: string, ahora?: number): boolean;
  registrarFallo(clave: string, ahora?: number): void;
  registrarExito(clave: string): void;
}

export function crearLimitadorLogin(opciones?: {
  maxIntentos?: number;
  ventanaMs?: number;
}): LimitadorLogin {
  const maxIntentos = opciones?.maxIntentos ?? 5;
  const ventanaMs = opciones?.ventanaMs ?? 15 * 60 * 1000;
  const intentos = new Map<string, { cantidad: number; ventanaInicio: number }>();

  function vigente(clave: string, ahora: number) {
    const registro = intentos.get(clave);
    if (!registro) return null;
    if (ahora - registro.ventanaInicio >= ventanaMs) {
      intentos.delete(clave);
      return null;
    }
    return registro;
  }

  return {
    estaBloqueado(clave, ahora = Date.now()) {
      const registro = vigente(clave, ahora);
      return !!registro && registro.cantidad >= maxIntentos;
    },
    registrarFallo(clave, ahora = Date.now()) {
      const registro = vigente(clave, ahora);
      if (registro) {
        registro.cantidad += 1;
      } else {
        intentos.set(clave, { cantidad: 1, ventanaInicio: ahora });
      }
    },
    registrarExito(clave) {
      intentos.delete(clave);
    },
  };
}

// Singleton para todo el proceso.
const globalParaLimitador = globalThis as unknown as { limitadorLogin?: LimitadorLogin };
export const limitadorLogin =
  globalParaLimitador.limitadorLogin ?? crearLimitadorLogin();
globalParaLimitador.limitadorLogin = limitadorLogin;
