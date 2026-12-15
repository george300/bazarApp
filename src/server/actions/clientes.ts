"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar, requireBazarRole } from "@/lib/tenant";
import { calcularSaldoCliente, esConsumidorFinal } from "@/lib/clientes-saldo";
import { obtenerMapaSaldos } from "@/server/services/clientes.service";
import {
  createClientePosSchema,
  createClienteSchema,
  pagoFiadoSchema,
  updateClienteSchema,
} from "@/lib/validations/clientes";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Clientes y fiado (por bazar).
 * - CRUD: solo ADMIN_BAZAR (en la action, no solo en la UI).
 * - Registrar un pago de fiado: cualquier usuario del bazar (es parte del cobro).
 * - Toda lectura/escritura filtra por el bazarId de la sesión.
 */

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function opcional(valor: string | undefined): string | undefined {
  return valor && valor !== "" ? valor : undefined;
}

function errorDeValidacion(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): ActionResult {
  const { fieldErrors } = error.flatten();
  const limpios: Record<string, string[]> = {};
  for (const [campo, mensajes] of Object.entries(fieldErrors)) {
    if (mensajes && mensajes.length > 0) limpios[campo] = mensajes;
  }
  return { ok: false, error: "Revisá los datos marcados.", fieldErrors: limpios };
}

function revalidarClientes(clienteId?: string) {
  revalidatePath("/app/clientes");
  revalidatePath("/app/ventas");
  if (clienteId) revalidatePath(`/app/clientes/${clienteId}`);
}

type Tx = Prisma.TransactionClient;

async function auditar(
  tx: Tx,
  datos: {
    bazarId: string;
    userId: string;
    action: string;
    entity: string;
    entityId?: string;
    metadata?: Record<string, string>;
  },
) {
  await tx.auditLog.create({ data: datos });
}

function esErrorUnico(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

function leerFormulario(formData: FormData) {
  return {
    name: texto(formData, "name"),
    documentId: texto(formData, "documentId"),
    phone: texto(formData, "phone"),
    email: texto(formData, "email"),
    address: texto(formData, "address"),
    notes: texto(formData, "notes"),
    creditLimit: texto(formData, "creditLimit"),
  };
}

function datosCliente(datos: {
  name: string;
  documentId?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  creditLimit?: string;
}) {
  return {
    name: datos.name,
    documentId: opcional(datos.documentId),
    phone: opcional(datos.phone),
    email: opcional(datos.email),
    address: opcional(datos.address),
    notes: opcional(datos.notes),
    creditLimit: datos.creditLimit ? new Decimal(datos.creditLimit) : null,
  };
}

// ---------- Alta / edición ----------

export async function createCliente(
  formData: FormData,
): Promise<ActionResult<{ clienteId: string }>> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = createClienteSchema.safeParse(leerFormulario(formData));
  if (!parsed.success) return errorDeValidacion(parsed.error);

  try {
    const cliente = await prisma.$transaction(async (tx) => {
      const creado = await tx.customer.create({
        data: { bazarId: bazar.id, ...datosCliente(parsed.data) },
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "CLIENTE_CREADO",
        entity: "Customer",
        entityId: creado.id,
        metadata: { name: creado.name },
      });
      return creado;
    });

    revalidarClientes(cliente.id);
    return { ok: true, data: { clienteId: cliente.id } };
  } catch (e) {
    if (esErrorUnico(e)) {
      return {
        ok: false,
        error: "Ya hay un cliente con esa cédula en este bazar.",
        fieldErrors: { documentId: ["Cédula duplicada"] },
      };
    }
    console.error("[clientes] createCliente", e);
    return { ok: false, error: "No se pudo crear el cliente. Intentá de nuevo." };
  }
}

export async function updateCliente(
  clienteId: string,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = updateClienteSchema.safeParse(leerFormulario(formData));
  if (!parsed.success) return errorDeValidacion(parsed.error);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.customer.findFirst({
        where: { id: clienteId, bazarId: bazar.id },
      });
      if (!existente) return { error: "El cliente no existe en este bazar." };

      await tx.customer.update({
        where: { id: existente.id },
        data: datosCliente(parsed.data),
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "CLIENTE_ACTUALIZADO",
        entity: "Customer",
        entityId: existente.id,
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarClientes(clienteId);
    return { ok: true };
  } catch (e) {
    if (esErrorUnico(e)) {
      return {
        ok: false,
        error: "Ya hay otro cliente con esa cédula en este bazar.",
        fieldErrors: { documentId: ["Cédula duplicada"] },
      };
    }
    console.error("[clientes] updateCliente", e);
    return { ok: false, error: "No se pudo guardar el cliente. Intentá de nuevo." };
  }
}

export async function setClienteActivo(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const clienteId = texto(formData, "clienteId");
  const activo = texto(formData, "activo") === "true";
  if (!clienteId) return { ok: false, error: "Datos inválidos." };

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.customer.findFirst({
        where: { id: clienteId, bazarId: bazar.id },
      });
      if (!existente) return { error: "El cliente no existe en este bazar." };

      await tx.customer.update({
        where: { id: existente.id },
        data: { isActive: activo },
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: activo ? "CLIENTE_ACTIVADO" : "CLIENTE_DESACTIVADO",
        entity: "Customer",
        entityId: existente.id,
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarClientes(clienteId);
    return { ok: true };
  } catch (e) {
    console.error("[clientes] setClienteActivo", e);
    return { ok: false, error: "No se pudo actualizar el cliente. Intentá de nuevo." };
  }
}

// ---------- Pago de deuda (fiado) ----------

export async function registrarPagoFiado(
  clienteId: string,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await getCurrentBazar().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés una sesión de bazar válida." };
  const { bazar, user } = ctx;

  const parsed = pagoFiadoSchema.safeParse({
    monto: texto(formData, "monto"),
    paymentMethod: texto(formData, "paymentMethod"),
    notes: texto(formData, "notes"),
  });
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const monto = new Decimal(parsed.data.monto);
  if (monto.lessThanOrEqualTo(0)) {
    return {
      ok: false,
      error: "El monto debe ser mayor a 0.",
      fieldErrors: { monto: ["Debe ser mayor a 0"] },
    };
  }

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const cliente = await tx.customer.findFirst({
        where: { id: clienteId, bazarId: bazar.id },
      });
      if (!cliente) return { error: "El cliente no existe en este bazar." };

      const entradas = await tx.customerLedgerEntry.findMany({
        where: { bazarId: bazar.id, customerId: cliente.id },
        select: { type: true, amount: true },
      });
      const saldo = calcularSaldoCliente(entradas);
      if (monto.greaterThan(saldo)) {
        return {
          error: `El pago supera la deuda actual (${saldo.toString()}).`,
        };
      }

      await tx.cashMovement.create({
        data: {
          bazarId: bazar.id,
          type: "INGRESO",
          categoryName: "Cobro fiado",
          amount: monto,
          description: `Pago de fiado de ${cliente.name}`,
          paymentMethod: parsed.data.paymentMethod,
          referenceType: "PAGO_FIADO",
          referenceId: cliente.id,
          userId: user.id,
        },
      });

      await tx.customerLedgerEntry.create({
        data: {
          bazarId: bazar.id,
          customerId: cliente.id,
          type: "PAGO_FIADO",
          amount: monto,
          notes: opcional(parsed.data.notes),
          userId: user.id,
        },
      });

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "CLIENTE_PAGO_FIADO",
        entity: "Customer",
        entityId: cliente.id,
        metadata: { monto: monto.toString(), metodo: parsed.data.paymentMethod },
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarClientes(clienteId);
    revalidatePath("/app/caja");
    return { ok: true };
  } catch (e) {
    console.error("[clientes] registrarPagoFiado", e);
    return { ok: false, error: "No se pudo registrar el pago. Intentá de nuevo." };
  }
}

// ---------- Buscador para el POS ----------

// ---------- Alta rápida desde el POS (cualquier rol del bazar) ----------

export async function crearClienteDesdePOS(
  input: unknown,
): Promise<ActionResult<ClientePosDTO>> {
  const ctx = await getCurrentBazar().catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés una sesión de bazar válida." };
  const { bazar, user } = ctx;

  const parsed = createClientePosSchema.safeParse(input);
  if (!parsed.success) return errorDeValidacion(parsed.error);
  const datos = parsed.data;

  const nombreCompleto = [datos.nombre, datos.apellido ?? ""]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" ");
  if (esConsumidorFinal(nombreCompleto)) {
    return {
      ok: false,
      error: "Ese nombre está reservado para el cliente por defecto.",
      fieldErrors: { nombre: ["Nombre reservado"] },
    };
  }

  const documentId = opcional(datos.documentId);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      if (documentId) {
        const duplicado = await tx.customer.findFirst({
          where: { bazarId: bazar.id, documentId },
          select: { id: true },
        });
        if (duplicado) {
          return { error: "Ya hay un cliente con esa cédula en este bazar." };
        }
      }

      const creado = await tx.customer.create({
        data: {
          bazarId: bazar.id,
          name: nombreCompleto,
          documentId,
          phone: datos.telefono,
          email: opcional(datos.correo),
          address: opcional(datos.direccion),
        },
      });

      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "CLIENTE_CREADO",
        entity: "Customer",
        entityId: creado.id,
        metadata: { name: creado.name, origen: "POS" },
      });

      return { error: null, cliente: creado };
    });

    if (resultado.error || !resultado.cliente) {
      return { ok: false, error: resultado.error ?? "No se pudo crear el cliente." };
    }

    revalidarClientes(resultado.cliente.id);
    return {
      ok: true,
      data: {
        id: resultado.cliente.id,
        name: resultado.cliente.name,
        phone: resultado.cliente.phone,
        balance: "0",
      },
    };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, error: "Ya hay un cliente con esa cédula en este bazar." };
    }
    console.error("[clientes] crearClienteDesdePOS", e);
    return { ok: false, error: "No se pudo crear el cliente. Intentá de nuevo." };
  }
}

export interface ClientePosDTO {
  id: string;
  name: string;
  phone: string | null;
  balance: string; // deuda actual (fiado), calculado del ledger
}

export async function buscarClientesPOS(query: string): Promise<ClientePosDTO[]> {
  const ctx = await getCurrentBazar().catch(() => null);
  if (!ctx) return [];
  const { bazar } = ctx;

  const q = query.trim();
  const clientes = await prisma.customer.findMany({
    where: {
      bazarId: bazar.id,
      isActive: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { phone: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 20,
  });

  const saldos = await obtenerMapaSaldos(
    bazar.id,
    clientes.map((c) => c.id),
  );

  return clientes.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    balance: (saldos.get(c.id) ?? new Decimal(0)).toString(),
  }));
}
