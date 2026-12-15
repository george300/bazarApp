import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Imágenes en el disco local del VPS: public/uploads/<carpeta>/...
 * Se usa para logos de bazares y fotos de productos.
 */

const MAX_BYTES = 2 * 1024 * 1024;

const EXT_POR_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

export function archivoDesdeFormulario(
  formData: FormData,
  campo: string,
): File | null {
  const archivo = formData.get(campo);
  return archivo instanceof File && archivo.size > 0 ? archivo : null;
}

export function validarImagen(archivo: File): string | null {
  if (!EXT_POR_MIME[archivo.type]) {
    return "La imagen debe ser PNG, JPG o WebP.";
  }
  if (archivo.size > MAX_BYTES) {
    return "La imagen no puede superar los 2 MB.";
  }
  return null;
}

export async function guardarImagen(
  archivo: File,
  carpetaRelativa: string[],
): Promise<string> {
  const carpeta = path.join(process.cwd(), "public", "uploads", ...carpetaRelativa);
  await mkdir(carpeta, { recursive: true });
  const nombre = `${Date.now()}-${randomUUID()}${EXT_POR_MIME[archivo.type]}`;
  await writeFile(
    path.join(carpeta, nombre),
    Buffer.from(await archivo.arrayBuffer()),
  );
  return `/uploads/${[...carpetaRelativa, nombre].join("/")}`;
}

export async function borrarImagen(url: string | null | undefined) {
  if (!url || !url.startsWith("/uploads/")) return;
  await unlink(path.join(process.cwd(), "public", url)).catch(() => undefined);
}
