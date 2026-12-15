import Link from "next/link";
import { BazarForm } from "../bazar-form";

// Alta de bazar + ADMIN_BAZAR inicial (solo SUPERADMIN, vía actions).
export default function NuevoBazarPage() {
  return (
    <section className="flex flex-col gap-5">
      <div>
        <Link
          href="/admin/bazares"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a bazares
        </Link>
        <h1 className="mt-2 text-xl font-bold">Nuevo bazar</h1>
        <p className="text-sm text-muted-foreground">
          Al crear, también queda creado el usuario encargado (ADMIN_BAZAR) de este bazar.
        </p>
      </div>
      <BazarForm
        modo="crear"
        valores={{
          name: "",
          slug: "",
          address: "",
          phone: "",
          email: "",
          currency: "ARS",
          timezone: "America/Argentina/Buenos_Aires",
          subscriptionFee: "10",
          subscriptionCurrency: "USD",
          subscriptionPeriodDays: "30",
        }}
      />
    </section>
  );
}
