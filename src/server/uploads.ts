import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Imágenes subidas en runtime (logos de bazares y fotos de productos).
 *
 * Se guardan FUERA de `public/` (Next en producción no sirve archivos
 * nuevos agregados a public/ después del build) y se sirven por la ruta
 * `GET /api/uploads/[...path]`, que lee el archivo en cada pedido.
 * Las URLs viejas `/uploads/...` siguen funcionando vía rewrite en
 * next.config hacia esa misma ruta.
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

/** Raíz en disco de los uploads nuevos (fuera de public/). */
export function raizUploads(): string {
  return path.join(process.cwd(), "uploads");
}

/** URL pública (vía API route) para un archivo recién guardado. */
export async function guardarImagen(
  archivo: File,
  carpetaRelativa: string[],
): Promise<string> {
  const carpeta = path.join(raizUploads(), ...carpetaRelativa);
  await mkdir(carpeta, { recursive: true });
  const nombre = `${Date.now()}-${randomUUID()}${EXT_POR_MIME[archivo.type]}`;
  await writeFile(
    path.join(carpeta, nombre),
    Buffer.from(await archivo.arrayBuffer()),
  );
  return `/api/uploads/${[...carpetaRelativa, nombre].join("/")}`;
}

export async function borrarImagen(url: string | null | undefined) {
  if (!url) return;
  const relativo = url.startsWith("/api/uploads/")
    ? url.slice("/api/uploads/".length)
    : url.startsWith("/uploads/")
      ? url.slice("/uploads/".length)
      : null;
  if (!relativo || relativo.includes("..")) return;

  // Borra en la raíz nueva y, por compatibilidad, en public/uploads (legacy).
  await unlink(path.join(raizUploads(), relativo)).catch(() => undefined);
  await unlink(path.join(process.cwd(), "public", "uploads", relativo)).catch(
    () => undefined,
  );
}
