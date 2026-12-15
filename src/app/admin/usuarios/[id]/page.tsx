import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatearFecha } from "@/lib/format";
import {
  ResetPasswordForm,
  UsuarioActivoPlataformaForm,
  UsuarioPlataformaForm,
} from "../usuario-form";

// Detalle/edición de un usuario de la plataforma.
export default async function UsuarioDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const [usuario, bazares, actividad] = await Promise.all([
    prisma.user.findUnique({
      where: { id: params.id },
      include: { bazar: { select: { id: true, name: true, slug: true } } },
    }),
    prisma.bazar.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    }),
    prisma.auditLog.findMany({
      where: { userId: params.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      include: { bazar: { select: { name: true } } },
    }),
  ]);
  if (!usuario) notFound();

  return (
    <section className="flex flex-col gap-8">
      <div>
        <Link href="/admin/usuarios" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Volver a usuarios
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-xl font-bold">{usuario.name}</h1>
            <p className="text-sm text-muted-foreground">
              {usuario.email} · {usuario.role}
              {usuario.bazar ? ` · ${usuario.bazar.name} (${usuario.bazar.slug})` : " · sin bazar"}
            </p>
          </div>
          <span
            className={
              usuario.isActive
                ? "rounded-full bg-green-600/10 px-2 py-0.5 text-xs font-medium text-green-700"
                : "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
            }
          >
            {usuario.isActive ? "Activo" : "Inactivo"}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Último ingreso:{" "}
          {usuario.lastLoginAt
            ? formatearFecha(usuario.lastLoginAt, usuario.bazar?.slug ? "UTC" : "UTC", true)
            : "todavía no ingresó"}
        </p>
      </div>

      <div className="rounded-lg border p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Datos y rol</h2>
          <UsuarioActivoPlataformaForm usuarioId={usuario.id} activo={usuario.isActive} />
        </div>
        <UsuarioPlataformaForm
          modo="editar"
          usuarioId={usuario.id}
          bazares={bazares}
          valores={{
            name: usuario.name,
            email: usuario.email,
            role: usuario.role,
            bazarId: usuario.bazarId ?? "",
          }}
        />
      </div>

      <div className="rounded-lg border p-4">
        <h2 className="mb-3 font-semibold">Contraseña</h2>
        <ResetPasswordForm usuarioId={usuario.id} />
      </div>

      {usuario.bazar && (
        <p className="text-sm">
          <Link href={`/admin/bazares/${usuario.bazar.id}`} className="underline underline-offset-4">
            Ver el bazar {usuario.bazar.name} →
          </Link>
        </p>
      )}

      <div>
        <h2 className="mb-3 font-semibold">Actividad reciente</h2>
        {actividad.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin acciones registradas.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {actividad.map((log) => (
              <li key={log.id} className="flex flex-wrap gap-x-2 text-muted-foreground">
                <span className="font-medium text-foreground">{log.action}</span>
                <span>{log.bazar ? `· ${log.bazar.name}` : "· plataforma"}</span>
                <span>· {formatearFecha(log.createdAt, "UTC", true)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
