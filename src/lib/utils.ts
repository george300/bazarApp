import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Helper estándar de shadcn/ui para componer clases Tailwind.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
