import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBazarRole, SinPermisoError } from "@/lib/tenant";
import { ProveedorForm } from "../proveedor-form";

// Alta de proveedor: solo ADMIN_BAZAR (la action lo vuelve a exigir).
export default async function NuevoProveedorPage() {
  let bazar;
  try {
    ({ bazar } = await requireBazarRole(["ADMIN_BAZAR"]));
  } catch (e) {
    if (e instanceof SinPermisoError) redirect("/app/proveedores");
    throw e;
  }

  return (
    <section className="flex flex-col gap-5">
      <div>
        <Link
          href="/app/proveedores"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a proveedores
        </Link>
        <h1 className="mt-2 text-xl font-bold">Nuevo proveedor</h1>
        <p className="text-sm text-muted-foreground">{bazar.name}</p>
      </div>
      <ProveedorForm
        modo="crear"
        valores={{ name: "", phone: "", email: "", address: "", notes: "" }}
      />
    </section>
  );
}
