import { randomBytes } from "node:crypto";

/**
 * SKU automático para productos sin código cargado a mano.
 * 8 caracteres alfanuméricos sin confusos (0/O, 1/I/L): 32^8 ≈ 1,1e12
 * combinaciones, así que la colisión es despreciable (y la action reintenta).
 * El SKU sigue siendo único por bazar en la DB.
 */
const ALFABETO_SKU = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generarSkuAleatorio(): string {
  const bytes = randomBytes(8);
  let sku = "";
  for (const byte of bytes) {
    sku += ALFABETO_SKU[byte % ALFABETO_SKU.length];
  }
  return sku;
}
