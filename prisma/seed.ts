import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

// tsx no carga .env solo (Prisma sí): se leen las variables si faltan.
function cargarEnvLocal() {
  try {
    const contenido = readFileSync(".env", "utf8");
    for (const linea of contenido.split(/\r?\n/)) {
      const limpia = linea.trim();
      if (!limpia || limpia.startsWith("#")) continue;
      const idx = limpia.indexOf("=");
      if (idx <= 0) continue;
      const clave = limpia.slice(0, idx).trim();
      const valor = limpia.slice(idx + 1).trim().replace(/^"(.*)"$/, "$1");
      if (!(clave in process.env)) process.env[clave] = valor;
    }
  } catch {
    // Sin .env: se usan solo las variables del entorno (falla con mensaje claro).
  }
}

// Seed del Paso 1: crea (o actualiza) SOLO el SUPERADMIN de la plataforma.
// Los bazares y sus ADMIN_BAZAR se crean desde el panel /admin (Fase 1, módulo siguiente).
const prisma = new PrismaClient();

async function main() {
  cargarEnvLocal();
  const email = process.env.SUPERADMIN_EMAIL;
  const password = process.env.SUPERADMIN_PASSWORD;
  const name = process.env.SUPERADMIN_NAME ?? "Superadmin";

  if (!email || !password) {
    throw new Error(
      "Faltan SUPERADMIN_EMAIL y/o SUPERADMIN_PASSWORD en .env (ver .env.example).",
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
      role: "SUPERADMIN",
      bazarId: null, // el SUPERADMIN no pertenece a ningún bazar
      isActive: true,
    },
    create: {
      email,
      name,
      passwordHash,
      role: "SUPERADMIN",
      bazarId: null,
      isActive: true,
    },
  });

  console.log(`SUPERADMIN listo: ${user.email} (id: ${user.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
