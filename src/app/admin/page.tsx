import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fechaHoyEnZona } from "@/lib/caja";
import { estadoSuscripcion } from "@/lib/suscripciones";
import { formatearMoneda } from "@/lib/format";

// Panel de plataforma: SOLO métricas agregadas (conteos), sin datos de negocio.
export default async function AdminHomePage() {
  const inicioMes = new Date();
  inicioMes.setUTCDate(1);
  inicioMes.setUTCHours(0, 0, 0, 0);

  const [porEstado, totalUsuarios, ventasCompletadas, totalProductos, bazaresSuscripcion, abonosMes] =
    await Promise.all([
      prisma.bazar.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.user.count(),
      prisma.sale.count({ where: { status: "COMPLETADA" } }),
      prisma.product.count(),
      prisma.bazar.findMany({
        select: { timezone: true, subscriptionPaidThrough: true, trialEndsAt: true },
      }),
      prisma.subscriptionPayment.groupBy({
        by: ["currency"],
        where: { paidAt: { gte: inicioMes } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

  const vencidos = bazaresSuscripcion.filter(
    (b) => estadoSuscripcion(b, fechaHoyEnZona(b.timezone)).estado === "VENCIDA",
  ).length;
  const abonosMesTexto =
    abonosMes.length === 0
      ? "—"
      : abonosMes
          .map((a) => formatearMoneda(a._sum.amount ?? 0, a.currency))
          .join(" · ");

  const activos = porEstado.find((g) => g.status === "ACTIVO")?._count._all ?? 0;
  const suspendidos =
    porEstado.find((g) => g.status === "SUSPENDIDO")?._count._all ?? 0;

  const metricas = [
    { label: "Bazares activos", valor: activos },
    { label: "Bazares suspendidos", valor: suspendidos },
    { label: "Usuarios en la plataforma", valor: totalUsuarios },
    { label: "Ventas completadas (histórico)", valor: ventasCompletadas },
    { label: "Productos cargados (todos los bazares)", valor: totalProductos },
    { label: "Bazares con suscripción vencida", valor: vencidos },
    { label: "Abonos de suscripción (este mes)", valor: abonosMesTexto },
  ];

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Panel de plataforma</h1>
          <p className="text-sm text-muted-foreground">
            Métricas agregadas de todos los bazares. Acá se gestionan los tenants,
            sin ver el detalle de negocio de ninguno.
          </p>
        </div>
        <Link
          href="/admin/bazares/nuevo"
          className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Nuevo bazar
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {metricas.map((m) => (
          <div key={m.label} className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">{m.label}</p>
            <p className="mt-1 text-2xl font-bold">{m.valor}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border p-4">
        <h2 className="font-semibold">Bazares</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Crear bazares con su encargado inicial, ver métricas por bazar,
          editar datos, suspender/reactivar y gestionar ADMIN_BAZAR.
        </p>
        <Link
          href="/admin/bazares"
          className="mt-3 inline-block text-sm font-medium underline underline-offset-4"
        >
          Ir a la lista de bazares →
        </Link>
      </div>

      <div className="rounded-lg border p-4">
        <h2 className="font-semibold">Suscripciones y usuarios</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Los bazares acceden solo si su cuota está cubierta por abonos (o están en
          prueba). Registrá abonos por bazar, gestioná todos los usuarios de la
          plataforma y revisá la auditoría completa.
        </p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm font-medium">
          <Link href="/admin/suscripciones" className="underline underline-offset-4">
            Suscripciones y abonos →
          </Link>
          <Link href="/admin/usuarios" className="underline underline-offset-4">
            Usuarios →
          </Link>
          <Link href="/admin/auditoria" className="underline underline-offset-4">
            Auditoría →
          </Link>
        </div>
      </div>
    </section>
  );
}
