# Mi Bazar — SaaS multi-tenant para bazares

Plataforma única (Next.js 14 + PostgreSQL/Prisma + Auth.js) donde cada bazar
es un tenant aislado por `bazarId`. Un solo dominio compartido: el usuario
entra con email + contraseña y va directo a **su** bazar.

- `/admin` → panel de plataforma (solo SUPERADMIN)
- `/app` → operación de un bazar (ADMIN_BAZAR / EMPLEADO), header con el nombre del bazar

## Estado

**Paso 1 (setup + auth multi-tenant), Módulo 1 (gestión de bazares),
Fase 2 (productos e inventario), Fase 3 (ventas/POS + clientes/fiado),
Fase 4 (compras + proveedores), Fase 5 (caja + banco del barrio),
Fase 6 (dashboard + reportes + exportación CSV) y Fase 7 (PWA/hardening) — completos.**
Incluye la migración inicial en `prisma/migrations/20261213083000_init/`.
El plan original quedó completo; lo que sigue es operativo (deploy, backups programados).

## Aislamiento multi-tenant (regla central)

- Toda tabla de negocio tiene `bazarId` (FK a `Bazar`) e índices `[bazarId, ...]`.
- Ninguna Server Action acepta `bazarId` del cliente: sale de la sesión con
  `getCurrentBazar()` (`src/lib/tenant.ts`) y se inyecta con `conBazarId()`
  (`src/lib/authz.ts`), que descarta cualquier `bazarId` enviado por el cliente.
- Lecturas por id: `findFirst({ where: { id, bazarId } })` → si es de otro
  bazar, "no encontrado", sin confirmar que existe.
- El middleware (`src/middleware.ts`) solo mira el JWT (role + bazarId);
  el layout de `/app` y cada action verifican contra la DB (bazar activo,
  usuario activo, rol) con `getCurrentBazar()` / `requireBazarRole()`.

## Puesta en marcha (local, sin Docker)

Mismo estilo que la otra app (sin Docker, procesos locales), pero con
puertos propios para que no haya interferencia ni ahora ni en producción:

| Componente | Esta app (bazar) | Otra app (referencia) |
| --- | --- | --- |
| Web / frontend | Next.js en **3003** | Next.js en 3001 |
| Backend | integrado en Next (Server Actions) | Express/Knex en 3002 |
| PostgreSQL | instancia propia en **5433**, base `bazar_app` | `localhost:5432`, base `delivery_app` |

Cada app tiene su instancia de PostgreSQL: cero interferencia entre sí.

Requisitos: Node 18+ y una instancia PostgreSQL local en el puerto **5433**
(independiente de la de tu otra app en 5432).

```powershell
# 1) Dependencias
npm.cmd install

# 2) Base propia en la instancia 5433 (una sola vez)
psql -h localhost -p 5433 -U postgres -c "CREATE DATABASE bazar_app;"

# 3) Variables de entorno
Copy-Item .env.example .env
# Completar AUTH_SECRET (largo y aleatorio), el password de Postgres en
# DATABASE_URL y SUPERADMIN_* en .env

# 4) Migraciones + SUPERADMIN inicial
npm.cmd run db:migrate
npm.cmd run db:seed

# 5) Desarrollo (http://localhost:3003)
npm.cmd run dev
```

> En PowerShell, si `npm`/`npx` fallan por la política de ejecución
> (`.ps1` bloqueado), usar siempre `npm.cmd` / `npx.cmd`.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm.cmd run dev` | Servidor de desarrollo |
| `npm.cmd run build` | Build de producción |
| `npm.cmd run typecheck` | TypeScript estricto |
| `npm.cmd test` | Tests unitarios (guard de rutas + aislamiento) |
| `npm.cmd run db:migrate` | Migraciones Prisma |
| `npm.cmd run db:seed` | Crea/actualiza el SUPERADMIN desde `.env` |
| `npm.cmd run db:studio` | Prisma Studio |

## Producción (VPS)

Puertos propios (sin interferencia con otras apps en 3001/3002/5432):
web en **3003** (PM2) y PostgreSQL en **5433** (solo localhost, no exponer).

```bash
npm ci
npx prisma migrate deploy
npm run build
pm2 start ecosystem.config.cjs && pm2 save
```

- **Nginx:** copiar `deploy/nginx-bazar.conf.example` a los sitios disponibles, reemplazar el dominio y sumar HTTPS con Certbot. HTTPS (o localhost) es obligatorio para la cámara y para instalar la PWA.
- **`.env` de producción:** `DATABASE_URL` a la instancia 5433 y `NEXTAUTH_URL` con `https://tu-dominio`. Cambiar `AUTH_SECRET` y la clave del SUPERADMIN.
- **Backups diarios** (rotación 7 días): `scripts/backup.sh` en Linux/cron (`0 2 * * * cd /ruta/bazar && ./scripts/backup.sh`) o `scripts/backup.ps1` en Windows (Programador de tareas). Restaurar con `pg_restore -h localhost -p 5433 -U postgres -d bazar_app backups/<archivo>.dump`.
- **PWA:** en producción se registra el service worker (Serwist), con shell precargada y `/offline.html` de respaldo. Sin conexión se ve el shell cached; las ventas y demás acciones necesitan conexión.
- **Login:** rate limiting de 5 intentos fallidos por IP+email en 15 minutos (en memoria del proceso PM2 único; si algún día hay varias réplicas, moverlo a la DB/Redis).
- **Administración responsive:** en web el panel usa menú lateral; en móvil, barra inferior. Bazares y usuarios tienen CRUD completo desde `/admin`.
- **Suscripciones/abonos:** cada bazar tiene una cuota de referencia (por defecto 10 USD por 30 días, configurable). El SUPERADMIN registra abonos en el detalle del bazar (`#suscripcion`) indicando los **días** a habilitar (15, 30 o personalizados): cada abono mueve la caducidad (`subscriptionPaidThrough`) desde el día del pago o desde el día siguiente a la cobertura anterior si se prepagó. Sin cobertura ni prueba vigente (30 días al crear el bazar), el acceso del bazar se bloquea con derivación a `/suscripcion-vencida`.

## Verificación rápida

- `GET /api/health` → `{ "status": "ok", "db": "ok" }` si la DB responde.
- Sin sesión: `/`, `/admin` y `/app` redirigen a `/login`.
- SUPERADMIN entra a `/admin`; ADMIN_BAZAR/EMPLEADO a `/app` (su bazar).
