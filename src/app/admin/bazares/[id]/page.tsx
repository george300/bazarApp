import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatearFecha, formatearMoneda } from "@/lib/format";
import { BazarForm } from "../bazar-form";
import { EstadoBazarForm } from "../estado-bazar-form";
import { UsuarioBazarForm } from "../usuario-form";
import { UsuarioActivoForm } from "../usuario-activo-form";
import { AbonoForm } from "./abono-form";
import { aFechaISO, estadoSuscripcion } from "@/lib/suscripciones";
import { fechaHoyEnZona } from "@/lib/caja";

// Detalle de un bazar (SUPERADMIN): datos del tenant, métricas AGREGADAS,
// sus usuarios ADMIN_BAZAR y la auditoría de acciones de plataforma.
// No se expone ningún dato de negocio (ventas individuales, productos, clientes).
export default async function BazarDetallePage({
  params,
}: {
  params: { id: string };
}) {
  const bazar = await prisma.bazar.findUnique({
    where: { id: params.id },
    include: {
      _count: { select: { users: true, products: true, sales: true } },
    },
  });
  if (!bazar) notFound();

  const [usuarios, ventasAgregadas, auditoria, pagos] = await Promise.all([
    prisma.user.findMany({
      where: { bazarId: bazar.id },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
    prisma.sale.aggregate({
      where: { bazarId: bazar.id, status: "COMPLETADA" },
      _count: { _all: true },
      _sum: { total: true },
    }),
    prisma.auditLog.findMany({
      where: { bazarId: bazar.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.subscriptionPayment.findMany({
      where: { bazarId: bazar.id },
      orderBy: { paidAt: "desc" },
      take: 30,
      include: { registeredBy: { select: { name: true } } },
    }),
  ]);

  const hoyISO = fechaHoyEnZona(bazar.timezone);
  const suscripcion = estadoSuscripcion(bazar, hoyISO);
  const estiloSuscripcion =
    suscripcion.estado === "VIGENTE"
      ? "bg-green-600/10 text-green-700"
      : suscripcion.estado === "POR_VENCER"
        ? "bg-amber-600/10 text-amber-700"
        : suscripcion.estado === "EN_PRUEBA"
          ? "bg-sky-600/10 text-sky-700"
          : "bg-destructive/10 text-destructive";
  const etiquetaSuscripcion = {
    VIGENTE: "Vigente",
    POR_VENCER: "Por vencer",
    EN_PRUEBA: "En prueba",
    VENCIDA: "Vencida",
  }[suscripcion.estado];
  const montoSugerido = bazar.subscriptionFee.toString();

  const usuariosActivos = usuarios.filter((u) => u.isActive).length;

  const metricas = [
    { label: "Usuarios (activos/total)", valor: `${usuariosActivos}/${usuarios.length}` },
    { label: "Productos", valor: bazar._count.products },
    { label: "Ventas completadas", valor: ventasAgregadas._count._all },
    {
      label: "Volumen de ventas",
      valor: ventasAgregadas._sum.total
        ? formatearMoneda(ventasAgregadas._sum.total, bazar.currency)
        : "—",
    },
  ];

  return (
    <section className="flex flex-col gap-8">
      <div>
        <Link
          href="/admin/bazares"
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Volver a bazares
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {bazar.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bazar.logoUrl} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded object-cover" />
          )}
          <div>
            <h1 className="text-xl font-bold">{bazar.name}</h1>
            <p className="text-sm text-muted-foreground">
              {bazar.slug} · {bazar.currency} · {bazar.timezone} · creado el{" "}
              {formatearFecha(bazar.createdAt, bazar.timezone)}
            </p>
          </div>
          <span
            className={
              bazar.status === "ACTIVO"
                ? "rounded-full bg-green-600/10 px-2 py-0.5 text-xs font-medium text-green-700"
                : "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
            }
          >
            {bazar.status === "ACTIVO" ? "Activo" : "Suspendido"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metricas.map((m) => (
          <div key={m.label} className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">{m.label}</p>
            <p className="mt-1 text-xl font-bold">{m.valor}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border p-4" id="suscripcion">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Suscripción y abonos</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${estiloSuscripcion}`}>
            {etiquetaSuscripcion}
            {suscripcion.diasRestantes !== null
              ? ` · ${suscripcion.diasRestantes} día(s)`
              : ""}
          </span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Cuota mensual</dt>
            <dd className="font-semibold">
              {formatearMoneda(bazar.subscriptionFee, bazar.subscriptionCurrency)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Cubierto hasta</dt>
            <dd className="font-semibold">
              {aFechaISO(bazar.subscriptionPaidThrough) ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Período de referencia</dt>
            <dd className="font-semibold">{bazar.subscriptionPeriodDays} días</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Prueba hasta</dt>
            <dd className="font-semibold">
              {bazar.trialEndsAt ? formatearFecha(bazar.trialEndsAt, bazar.timezone) : "—"}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-sm text-muted-foreground">
          {suscripcion.estado === "VENCIDA"
            ? "Sin cobertura: los usuarios de este bazar no pueden acceder hasta registrar un abono."
            : "Cada abono compra días de acceso (15, 30 o los que cargues) y mueve la fecha de caducidad."}
        </p>

        <div className="mt-4">
          <AbonoForm
            bazarId={bazar.id}
            cuota={montoSugerido}
            periodoDias={bazar.subscriptionPeriodDays}
            moneda={bazar.subscriptionCurrency}
            fechaHoy={hoyISO}
          />
        </div>

        <h3 className="mt-5 mb-2 text-sm font-semibold">Abonos registrados</h3>
        {pagos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay abonos registrados.</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
                <span>
                  {formatearMoneda(p.amount, p.currency)} · {p.method} · {p.daysCovered} día(s)
                  {p.reference ? ` · ${p.reference}` : ""}
                  <span className="block text-xs text-muted-foreground">
                    {formatearFecha(p.paidAt, bazar.timezone, true)} · por {p.registeredBy.name}
                    {p.paidThroughAfter
                      ? ` · cubierto hasta ${aFechaISO(p.paidThroughAfter)}`
                      : ""}
                  </span>
                </span>
                {p.notes && <span className="text-xs text-muted-foreground">{p.notes}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border p-4">
        <h2 className="font-semibold">Estado del bazar</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {bazar.status === "ACTIVO"
            ? "Operando: sus usuarios pueden ingresar y trabajar con normalidad."
            : "Suspendido: ningún usuario del bazar puede operar hasta reactivarlo."}
        </p>
        <div className="mt-3">
          <EstadoBazarForm bazarId={bazar.id} estadoActual={bazar.status} />
        </div>
      </div>

      <div>
        <h2 className="mb-3 font-semibold">Datos del bazar</h2>
        <BazarForm
          modo="editar"
          bazarId={bazar.id}
          valores={{
            name: bazar.name,
            slug: bazar.slug,
            address: bazar.address ?? "",
            phone: bazar.phone ?? "",
            email: bazar.email ?? "",
            currency: bazar.currency,
            timezone: bazar.timezone,
            subscriptionFee: bazar.subscriptionFee.toString(),
            subscriptionCurrency: bazar.subscriptionCurrency,
            subscriptionPeriodDays: String(bazar.subscriptionPeriodDays),
            logoUrl: bazar.logoUrl,
          }}
        />
      </div>

      <div>
        <h2 className="mb-3 font-semibold">Usuarios del bazar</h2>
        <div className="flex flex-col gap-2">
          {usuarios.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">
                  {u.name}{" "}
                  <span className="text-xs text-muted-foreground">
                    {u.role} · {u.email}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {u.isActive ? "Activo" : "Desactivado"}
                  {u.lastLoginAt
                    ? ` · último ingreso ${formatearFecha(u.lastLoginAt, bazar.timezone, true)}`
                    : " · todavía no ingresó"}
                </p>
              </div>
              <UsuarioActivoForm bazarId={bazar.id} userId={u.id} activo={u.isActive} />
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-lg border p-4">
          <h3 className="mb-1 text-sm font-semibold">Nuevo encargado (ADMIN_BAZAR)</h3>
          <p className="mb-3 text-xs text-muted-foreground">
            Los EMPLEADOS los crea después el propio bazar desde su panel.
          </p>
          <UsuarioBazarForm bazarId={bazar.id} />
        </div>
      </div>

      <div>
        <h2 className="mb-3 font-semibold">Auditoría reciente</h2>
        {auditoria.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin movimientos registrados.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {auditoria.map((log) => (
              <li key={log.id} className="flex flex-wrap gap-x-2 text-muted-foreground">
                <span className="font-medium text-foreground">{log.action}</span>
                <span>
                  por {log.user?.name ?? "—"} ({log.user?.email ?? "—"})
                </span>
                <span>· {formatearFecha(log.createdAt, bazar.timezone, true)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
