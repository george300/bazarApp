/// <reference lib="webworker" />
import { defaultCache } from "@serwist/next/worker";
import { Serwist } from "serwist";

// Service worker (Serwist): precache de assets + offline shell.
// `__SW_MANIFEST` lo inyecta @serwist/next en el build (public/sw.js).
const manifestInyectado = (
  self as unknown as {
    __SW_MANIFEST: (string | { url: string; revision?: string | null })[];
  }
).__SW_MANIFEST;

const serwist = new Serwist({
  precacheEntries: manifestInyectado,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: defaultCache,
  fallbacks: {
    entries: [
      {
        url: "/offline.html",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();
