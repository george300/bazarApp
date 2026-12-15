import Link from "next/link";
import { getCurrentBazar } from "@/lib/tenant";
import { obtenerOCrearConsumidorFinal } from "@/server/services/clientes.service";
import { PosForm } from "./pos";

export default async function NuevaVentaPage() {
  const { bazar } = await getCurrentBazar();
  const consumidorFinal = await obtenerOCrearConsumidorFinal(bazar.id);

  return (
    <section className="flex flex-col gap-4">
      <div>
        <Link
          href="/app/ventas"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a ventas
        </Link>
        <h1 className="mt-2 text-xl font-bold">Nueva venta</h1>
        <p className="text-sm text-muted-foreground">
          {bazar.name} · los precios y el stock se verifican al confirmar.
        </p>
      </div>
      <PosForm
        moneda={bazar.currency}
        bazarId={bazar.id}
        consumidorFinal={{
          id: consumidorFinal.id,
          name: consumidorFinal.name,
          phone: null,
          balance: "0",
        }}
      />
    </section>
  );
}
