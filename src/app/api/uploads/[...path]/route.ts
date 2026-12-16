import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth";
import { raizUploads } from "@/server/uploads";

export const dynamic = "force-dynamic";

const TIPO_POR_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

/**
 * Sirve imágenes subidas en runtime (logos/fotos) leyendo el disco en cada
 * pedido: los archivos nuevos se ven sin reiniciar ni rebuild.
 * Requiere sesión activa (son imágenes privadas de cada bazar).
 * Busca primero en `uploads/` (nueva) y después en `public/uploads/` (legacy).
 */
export async function GET(
  _request: Request,
  { params }: { params: { path: string[] } },
) {
  const session = await auth();
  if (!session?.user) {
    return new Response("No autenticado", { status: 401 });
  }

  const segmentos = params.path ?? [];
  const extension = path.extname(segmentos[segmentos.length - 1] ?? "").toLowerCase();
  const contentType = TIPO_POR_EXTENSION[extension];
  if (!contentType || segmentos.some((s) => !s || s === "." || s === "..")) {
    return new Response("No encontrado", { status: 404 });
  }

  const candidatos = [
    path.join(raizUploads(), ...segmentos),
    path.join(process.cwd(), "public", "uploads", ...segmentos),
  ];

  for (const candidato of candidatos) {
    const resuelto = path.resolve(candidato);
    const raiz = path.resolve(path.dirname(candidato));
    if (!resuelto.startsWith(raiz)) continue;

    try {
      const contenido = await readFile(resuelto);
      return new Response(contenido, {
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(contenido.byteLength),
          // Nombre único por archivo (timestamp+uuid): cache inmutable privada.
          "Cache-Control": "private, max-age=31536000, immutable",
        },
      });
    } catch {
      // Probar el siguiente candidato (nueva -> legacy).
    }
  }

  return new Response("No encontrado", { status: 404 });
}
