"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

interface DetectorBarcode {
  detect: (fuente: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

/**
 * Escaneo de códigos de barras/QR con la cámara del celular (BarcodeDetector).
 * Si el navegador no lo soporta, avisa y se sigue con la búsqueda manual.
 */
export function BarcodeScanner({
  onDetected,
  etiqueta = "Escanear código",
}: {
  onDetected: (codigo: string) => void;
  etiqueta?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [soportado, setSoportado] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const detectandoRef = useRef(false);

  useEffect(() => {
    const tieneDetector =
      typeof window !== "undefined" &&
      "BarcodeDetector" in window &&
      !!navigator.mediaDevices?.getUserMedia;
    setSoportado(tieneDetector);
  }, []);

  const detener = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    detectandoRef.current = false;
  }, []);

  useEffect(() => {
    if (!abierto) return;
    if (!soportado) {
      setError("Este navegador no soporta el escaneo con cámara. Buscá el código a mano.");
      return;
    }

    let cancelado = false;
    setError(null);

    (async () => {
      try {
        const Ctor = (
          window as unknown as {
            BarcodeDetector: new (opts: { formats: string[] }) => DetectorBarcode;
          }
        ).BarcodeDetector;
        const detector = new Ctor({
          formats: [
            "ean_13",
            "ean_8",
            "upc_a",
            "upc_e",
            "code_128",
            "code_39",
            "qr_code",
          ],
        });

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (cancelado) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);

        let ultimoIntento = 0;
        const buscar = (ahora: number) => {
          if (cancelado) return;
          if (ahora - ultimoIntento >= 250 && video.readyState >= 2 && !detectandoRef.current) {
            ultimoIntento = ahora;
            detectandoRef.current = true;
            detector
              .detect(video)
              .then((codigos) => {
                const valor = codigos?.[0]?.rawValue;
                if (valor && !cancelado) {
                  detener();
                  setAbierto(false);
                  onDetected(valor);
                  return;
                }
              })
              .catch(() => undefined)
              .finally(() => {
                detectandoRef.current = false;
              });
          }
          rafRef.current = requestAnimationFrame(buscar);
        };
        rafRef.current = requestAnimationFrame(buscar);
      } catch {
        if (!cancelado) {
          setError("No se pudo abrir la cámara. Revisá los permisos o buscá el código a mano.");
        }
      }
    })();

    return () => {
      cancelado = true;
      detener();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, soportado]);

  useEffect(() => detener, [detener]);

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => setAbierto(true)}
      >
        {etiqueta}
      </Button>

      {abierto && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4">
          <p className="py-2 text-center text-sm font-medium text-white">
            Apuntá la cámara al código de barras
          </p>
          {error ? (
            <p className="mx-auto max-w-sm py-8 text-center text-sm text-white">{error}</p>
          ) : (
            <video
              ref={videoRef}
              className="mx-auto max-h-[65dvh] w-full max-w-md flex-1 rounded-lg object-cover"
              autoPlay
              playsInline
              muted
            />
          )}
          <div className="flex justify-center py-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                detener();
                setAbierto(false);
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

/** Botón para la pantalla de productos: escanea y busca el código en el listado. */
export function EscanearCodigoProductos() {
  const router = useRouter();
  return (
    <BarcodeScanner
      etiqueta="Escanear código"
      onDetected={(codigo) =>
        router.push(`/app/productos?q=${encodeURIComponent(codigo)}`)
      }
    />
  );
}
