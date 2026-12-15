import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { UsuarioPlataformaForm } from "../usuario-form";

export default async function NuevoUsuarioPage() {
  const bazares = await prisma.bazar.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true },
  });

  return (
    <section className="flex flex-col gap-5">
      <div>
        <Link href="/admin/usuarios" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Volver a usuarios
        </Link>
        <h1 className="mt-2 text-xl font-bold">Nuevo usuario</h1>
        <p className="text-sm text-muted-foreground">
          Superadmin va sin bazar; los demás roles pertenecen a un bazar.
        </p>
      </div>
      <UsuarioPlataformaForm
        modo="crear"
        bazares={bazares}
        valores={{ name: "", email: "", role: "ADMIN_BAZAR", bazarId: "" }}
      />
    </section>
  );
}
