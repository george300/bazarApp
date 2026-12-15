import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { fechaHoyEnZona, inicioDiaEnZona, sumarDiasISO } from "@/lib/caja";
import { serieVentasDiarias, type PuntoSerieVentas } from "@/lib/reportes";

/**
 * Datos de reportes SIEMPRE filtrados por el bazarId recibido
 * (el caller lo obtiene de la sesión con getCurrentBazar).
 */

export interface TopProducto {
  nombre: string;
  cantidad: string;
  monto: string;
  ventas: number;
}

/** Serie de ventas diarias de los últimos `dias` días (zona del bazar). */
export async function obtenerSerieVentas(
  bazarId: string,
  timezone: string,
  dias: number,
): Promise<PuntoSerieVentas[]> {
  const hoy = fechaHoyEnZona(timezone);
  const primerDia = sumarDiasISO(hoy, -(dias - 1));
  const desde = inicioDiaEnZona(primerDia, timezone);

  const ventas = await prisma.sale.findMany({
    where: { bazarId, status: "COMPLETADA", createdAt: { gte: desde } },
    select: { createdAt: true, total: true, status: true },
  });

  return serieVentasDiarias(ventas, timezone, dias, hoy);
}

/** Productos más vendidos (por monto) desde una fecha, solo ventas completadas. */
export async function obtenerTopProductos(
  bazarId: string,
  desde: Date,
  cantidad = 5,
): Promise<TopProducto[]> {
  const filas = await prisma.saleItem.groupBy({
    by: ["productName"],
    where: {
      bazarId,
      sale: { status: "COMPLETADA", createdAt: { gte: desde } },
    },
    _sum: { quantity: true, subtotal: true },
    _count: { _all: true },
    orderBy: { _sum: { subtotal: "desc" } },
    take: cantidad,
  });

  return filas.map((f) => ({
    nombre: f.productName,
    cantidad: (f._sum.quantity ?? new Decimal(0)).toString(),
    monto: (f._sum.subtotal ?? new Decimal(0)).toString(),
    ventas: f._count._all,
  }));
}

// ---------- Historial económico unificado ----------

export type TipoHistorial =
  | "TODOS"
  | "VENTA"
  | "COMPRA"
  | "CAJA"
  | "BANCO"
  | "FIADO_PAGO";

export interface EntradaHistorial {
  id: string;
  tipo: Exclude<TipoHistorial, "TODOS">;
  etiqueta: string;
  fecha: Date;
  detalle: string;
  usuario: string;
  monto: string; // con signo; "0" para anuladas
  href: string | null;
}

export interface FiltrosHistorial {
  desde: Date;
  hasta: Date; // exclusivo
  usuarioId?: string;
  tipo: TipoHistorial;
}

/**
 * Une ventas, compras, caja manual, cobros de fiado y banco en una sola
 * línea de tiempo. Para no duplicar: las ventas/compras ya cuentan como
 * VENTA/COMPRA (sus CashMovement asociados no se listan de nuevo);
 * el cobro de fiado sí entra como FIADO_PAGO porque no es una venta.
 */
export async function obtenerHistorialEconomico(
  bazarId: string,
  filtros: FiltrosHistorial,
): Promise<EntradaHistorial[]> {
  const { desde, hasta, usuarioId, tipo } = filtros;
  const entradas: EntradaHistorial[] = [];

  if (tipo === "TODOS" || tipo === "VENTA") {
    const ventas = await prisma.sale.findMany({
      where: {
        bazarId,
        createdAt: { gte: desde, lt: hasta },
        ...(usuarioId ? { sellerId: usuarioId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        customer: { select: { name: true } },
        seller: { select: { name: true } },
      },
    });
    for (const v of ventas) {
      entradas.push({
        id: `venta-${v.id}`,
        tipo: "VENTA",
        etiqueta: v.status === "ANULADA" ? "Venta anulada" : "Venta",
        fecha: v.createdAt,
        detalle: `Ticket #${v.ticketNumber} · ${v.paymentMethod}${v.customer ? ` · ${v.customer.name}` : ""}`,
        usuario: v.seller.name,
        monto: v.status === "COMPLETADA" ? v.total.toString() : "0",
        href: `/app/ventas/${v.id}`,
      });
    }
  }

  if (tipo === "TODOS" || tipo === "COMPRA") {
    const compras = await prisma.purchase.findMany({
      where: {
        bazarId,
        date: { gte: desde, lt: hasta },
        ...(usuarioId ? { createdById: usuarioId } : {}),
      },
      orderBy: { date: "desc" },
      take: 200,
      include: { createdBy: { select: { name: true } } },
    });
    for (const c of compras) {
      entradas.push({
        id: `compra-${c.id}`,
        tipo: "COMPRA",
        etiqueta: c.status === "ANULADA" ? "Compra anulada" : "Compra",
        fecha: c.date,
        detalle: c.supplierName,
        usuario: c.createdBy.name,
        monto: c.status === "REGISTRADA" ? c.total.negated().toString() : "0",
        href: `/app/compras/${c.id}`,
      });
    }
  }

  if (tipo === "TODOS" || tipo === "CAJA" || tipo === "FIADO_PAGO") {
    const movimientos = await prisma.cashMovement.findMany({
      where: {
        bazarId,
        date: { gte: desde, lt: hasta },
        referenceType: { in: ["MANUAL", "PAGO_FIADO"] },
        ...(usuarioId ? { userId: usuarioId } : {}),
      },
      orderBy: { date: "desc" },
      take: 200,
      include: { user: { select: { name: true } } },
    });
    for (const m of movimientos) {
      const esPagoFiado = m.referenceType === "PAGO_FIADO";
      if (tipo === "FIADO_PAGO" && !esPagoFiado) continue;
      if (tipo === "CAJA" && esPagoFiado) continue;
      entradas.push({
        id: `caja-${m.id}`,
        tipo: esPagoFiado ? "FIADO_PAGO" : "CAJA",
        etiqueta: esPagoFiado ? "Cobro de fiado" : m.type === "INGRESO" ? "Ingreso" : "Egreso",
        fecha: m.date,
        detalle: `${m.description} · ${m.categoryName}`,
        usuario: m.user.name,
        monto: (m.type === "INGRESO" ? m.amount : m.amount.negated()).toString(),
        href: esPagoFiado && m.referenceId ? `/app/clientes/${m.referenceId}` : "/app/caja/movimientos",
      });
    }
  }

  if (tipo === "TODOS" || tipo === "BANCO") {
    const movimientos = await prisma.bankTransaction.findMany({
      where: {
        bazarId,
        date: { gte: desde, lt: hasta },
        ...(usuarioId ? { userId: usuarioId } : {}),
      },
      orderBy: { date: "desc" },
      take: 200,
      include: { user: { select: { name: true } } },
    });
    for (const m of movimientos) {
      entradas.push({
        id: `banco-${m.id}`,
        tipo: "BANCO",
        etiqueta: m.type === "DEPOSITO" ? "Depósito banco" : "Retiro banco",
        fecha: m.date,
        detalle: m.concept ?? m.reference ?? "Banco del barrio",
        usuario: m.user.name,
        monto: (m.type === "DEPOSITO" ? m.amount : m.amount.negated()).toString(),
        href: "/app/banco",
      });
    }
  }

  entradas.sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
  return entradas.slice(0, 200);
}
