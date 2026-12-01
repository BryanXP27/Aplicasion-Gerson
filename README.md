# Pollería Gerson

Aplicación web de gestión para una pollería: mesas, pedidos, cocina, pagos, inventario y finanzas. La interfaz y la API viven en un mismo proyecto Next.js y la información se guarda en PostgreSQL.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4 y componentes Radix UI
- Prisma ORM 5 sobre PostgreSQL (Neon en producción)
- Autenticación con JWT (`jose`) y contraseñas con `bcryptjs`
- Pruebas con Jest
- Despliegue en Google Cloud Run mediante Cloud Build y Artifact Registry

## Desarrollo local

Requisitos: Node.js 20, npm y una base PostgreSQL accesible.

```bash
npm ci
cp .env.example .env.local   # completar DATABASE_URL y JWT_SECRET
npx prisma generate
npx prisma migrate deploy
npm run dev
```

La aplicación queda en `http://localhost:3000`.

Alternativa con contenedores (solo PostgreSQL + aplicación):

```bash
docker compose up --build
```

## Scripts útiles

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Genera Prisma y compila para producción |
| `npm start` | Ejecuta la compilación de producción |
| `npm run lint` | ESLint (bloqueante en CI) |
| `npx tsc --noEmit` | Verificación de tipos |
| `npx jest --runInBand` | Pruebas |
| `npm run smoke` | Smoke test HTTP contra staging (requiere `SMOKE_BASE_URL`, `SMOKE_EMAIL`, `SMOKE_PASSWORD`) |
| `npm run db:migrate` | Crea una migración en desarrollo |
| `npm run db:deploy` | Aplica migraciones pendientes |
| `npm run db:seed` | Datos iniciales (solo desarrollo) |

## Despliegue

Producción corre en Cloud Run (`polleria-gerson`, región `us-central1`) y la base de datos es Neon. El pipeline `cloudbuild.yaml` construye una imagen inmutable por build, la publica en Artifact Registry y despliega en Cloud Run leyendo los secretos desde Secret Manager.

Antes de producción, cada release se valida en `polleria-gerson-staging` (pipeline `cloudbuild.staging.yaml`, rama de Neon y secretos propios) con `npm run smoke`.

- Guía de despliegue: [docs/DESPLIEGUE_GCP.md](docs/DESPLIEGUE_GCP.md)
- Procedimiento de rollback: [docs/RUNBOOK_ROLLBACK.md](docs/RUNBOOK_ROLLBACK.md)
- Arquitectura y modelo de datos: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md)

## Seguridad

- No se versionan credenciales. `DATABASE_URL`, `DIRECT_DATABASE_URL` y `JWT_SECRET` se administran en Secret Manager.
- El login tiene límite de intentos y no incluye usuarios de rescate con contraseña fija.
- Las rutas de API validan sesión y rol antes de operar.
- El CI ejecuta tipos, lint, pruebas y build en cada cambio a `main`.
