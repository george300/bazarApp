import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBazarRole, SinPermisoError } from "@/lib/tenant";
import { ClienteForm } from "../cliente-form";

// Alta de cliente: solo ADMIN_BAZAR (la action lo vuelve a exigir).
export default async function NuevoClientePage() {
  let bazar;
  try {
    ({ bazar } = await requireBazarRole(["ADMIN_BAZAR"]));
  } catch (e) {
    if (e instanceof SinPermisoError) redirect("/app/clientes");
    throw e;
  }

  return (
    <section className="flex flex-col gap-5">
      <div>
        <Link
          href="/app/clientes"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a clientes
        </Link>
        <h1 className="mt-2 text-xl font-bold">Nuevo cliente</h1>
        <p className="text-sm text-muted-foreground">{bazar.name}</p>
      </div>
      <ClienteForm
        modo="crear"
        valores={{
          name: "",
          documentId: "",
          phone: "",
          email: "",
          address: "",
          notes: "",
          creditLimit: "",
        }}
      />
    </section>
  );
}
