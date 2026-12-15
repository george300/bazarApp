"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentBazar, requireBazarRole } from "@/lib/tenant";
import {
  createProveedorSchema,
  updateProveedorSchema,
} from "@/lib/validations/compras";
import type { ActionResult } from "@/server/actions/bazares";

/**
 * Proveedores (por bazar). CRUD solo ADMIN_BAZAR; el buscador del alta de
 * compra lo puede usar cualquier usuario del bazar.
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

function revalidarProveedores(proveedorId?: string) {
  revalidatePath("/app/proveedores");
  revalidatePath("/app/compras");
  if (proveedorId) revalidatePath(`/app/proveedores/${proveedorId}`);
}

type Tx = Prisma.TransactionClient;

async function auditar(
  tx: Tx,
  datos: { bazarId: string; userId: string; action: string; entity: string; entityId?: string },
) {
  await tx.auditLog.create({ data: datos });
}

function leerFormulario(formData: FormData) {
  return {
    name: texto(formData, "name"),
    phone: texto(formData, "phone"),
    email: texto(formData, "email"),
    address: texto(formData, "address"),
    notes: texto(formData, "notes"),
  };
}

function datosProveedor(datos: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}) {
  return {
    name: datos.name,
    phone: opcional(datos.phone),
    email: opcional(datos.email),
    address: opcional(datos.address),
    notes: opcional(datos.notes),
  };
}

export async function createProveedor(
  formData: FormData,
): Promise<ActionResult<{ proveedorId: string }>> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = createProveedorSchema.safeParse(leerFormulario(formData));
  if (!parsed.success) return errorDeValidacion(parsed.error);

  try {
    const proveedor = await prisma.$transaction(async (tx) => {
      const creado = await tx.supplier.create({
        data: { bazarId: bazar.id, ...datosProveedor(parsed.data) },
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "PROVEEDOR_CREADO",
        entity: "Supplier",
        entityId: creado.id,
      });
      return creado;
    });

    revalidarProveedores(proveedor.id);
    return { ok: true, data: { proveedorId: proveedor.id } };
  } catch (e) {
    console.error("[proveedores] createProveedor", e);
    return { ok: false, error: "No se pudo crear el proveedor. Intentá de nuevo." };
  }
}

export async function updateProveedor(
  proveedorId: string,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const parsed = updateProveedorSchema.safeParse(leerFormulario(formData));
  if (!parsed.success) return errorDeValidacion(parsed.error);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.supplier.findFirst({
        where: { id: proveedorId, bazarId: bazar.id },
      });
      if (!existente) return { error: "El proveedor no existe en este bazar." };

      await tx.supplier.update({
        where: { id: existente.id },
        data: datosProveedor(parsed.data),
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: "PROVEEDOR_ACTUALIZADO",
        entity: "Supplier",
        entityId: existente.id,
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarProveedores(proveedorId);
    return { ok: true };
  } catch (e) {
    console.error("[proveedores] updateProveedor", e);
    return { ok: false, error: "No se pudo guardar el proveedor. Intentá de nuevo." };
  }
}

export async function setProveedorActivo(formData: FormData): Promise<ActionResult> {
  const ctx = await requireBazarRole(["ADMIN_BAZAR"]).catch(() => null);
  if (!ctx) return { ok: false, error: "No tenés permiso para esta acción." };
  const { bazar, user } = ctx;

  const proveedorId = texto(formData, "proveedorId");
  const activo = texto(formData, "activo") === "true";
  if (!proveedorId) return { ok: false, error: "Datos inválidos." };

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existente = await tx.supplier.findFirst({
        where: { id: proveedorId, bazarId: bazar.id },
      });
      if (!existente) return { error: "El proveedor no existe en este bazar." };

      await tx.supplier.update({
        where: { id: existente.id },
        data: { isActive: activo },
      });
      await auditar(tx, {
        bazarId: bazar.id,
        userId: user.id,
        action: activo ? "PROVEEDOR_ACTIVADO" : "PROVEEDOR_DESACTIVADO",
        entity: "Supplier",
        entityId: existente.id,
      });
      return { error: null };
    });

    if (resultado.error) return { ok: false, error: resultado.error };
    revalidarProveedores(proveedorId);
    return { ok: true };
  } catch (e) {
    console.error("[proveedores] setProveedorActivo", e);
    return { ok: false, error: "No se pudo actualizar el proveedor. Intentá de nuevo." };
  }
}

export interface ProveedorCompraDTO {
  id: string;
  name: string;
  phone: string | null;
}

export async function buscarProveedoresCompra(query: string): Promise<ProveedorCompraDTO[]> {
  const ctx = await getCurrentBazar().catch(() => null);
  if (!ctx) return [];
  const { bazar } = ctx;

  const q = query.trim();
  const proveedores = await prisma.supplier.findMany({
    where: {
      bazarId: bazar.id,
      isActive: true,
      ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
    },
    orderBy: { name: "asc" },
    take: 20,
  });

  return proveedores.map((p) => ({ id: p.id, name: p.name, phone: p.phone }));
}
