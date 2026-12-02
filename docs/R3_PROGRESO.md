# R3 — Estado del refactor de arquitectura

**Última actualización:** 2026-12-02
**Rama de trabajo:** `release/3-arquitectura` (igual a `main`)
**Último commit:** `d35ad75 refactor(dashboard, finanzas): move metrics and finance logic into services and repositories`

## Objetivo

Migrar de rutas que hablan con Prisma a `app -> services -> repositories -> Prisma`,
sin cambiar comportamiento ni esquema. Prioridad: módulos que tocan dinero.

## Estado actual

| Módulo | Estado | Servicio | Repositorios |
|---|---|---|---|
| Pedidos | ✅ desplegado | `lib/services/pedidos.service.ts` | `pedidos`, `productos`, `mesas`, `inventario` |
| Pagos | ✅ desplegado | `lib/services/pagos.service.ts` | `pedidos`, `ingresos`, `mesas` |
| Dashboard | ✅ desplegado | `lib/services/dashboard.service.ts` | `dashboard` |
| Finanzas (ingresos, gastos, presupuestos, resumen) | ✅ desplegado | `lib/services/finanzas.service.ts` | `ingresos`, `gastos`, `presupuestos` |
| Cocina | ⬜ pendiente | — | — |
| Mesas | ⬜ pendiente | — | — |
| Productos | ⬜ pendiente | — | — |
| Usuarios | ⬜ pendiente | — | — |
| Insumos | ⬜ pendiente | — | — |
| Inventario | ⬜ pendiente | — | — |

## Producción

| Elemento | Valor |
|---|---|
| Revisión | `polleria-gerson-00023-l55` (100% del tráfico) |
| Imagen | `…/polleria-gerson@sha256:df6f8ab5ff32e319848d9eaa62e0fe4edf1a09346367042e5ba1bc08bab965de` |
| Health | `200` · `database: connected` |
| Secretos | `DATABASE_URL`, `DIRECT_DATABASE_URL`, `JWT_SECRET` desde Secret Manager |
| URL | https://polleria-gerson-pg574j7ika-uc.a.run.app |

### Rollback

Volver a la revisión anterior (R3.1 + R3.2) con los mismos secretos:

```bash
gcloud run deploy polleria-gerson \
  --image us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson@sha256:98a893fdc82096f0ea9e5bedd417d42232abdde9570bf8694ade04c788e4160b \
  --region us-central1 \
  --set-secrets DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,JWT_SECRET=JWT_SECRET:latest
```

Imagen original previa a R3 (por si acaso):
`sha256:d49913d2bea6f91e90699f0d953fb220c9ba449e751b9935c23d6e2c084ea8ce`.

## Validación usada en cada módulo

```powershell
# En PowerShell, `node` a secas apunta a un shim roto:
# usar `npm run …` o "C:\Program Files\nodejs\node.exe".

npx jest            # 43/43 en verde (11 suites) al cierre de R3.3
npx tsc --noEmit    # limpio
npx eslint lib/repositories lib/services app/api/<modulo>
```

Staging:

```powershell
gcloud builds submit --config cloudbuild.staging.yaml --quiet

$env:SMOKE_BASE_URL = (gcloud run services describe polleria-gerson-staging --region us-central1 --format='value(status.url)')
$env:SMOKE_EMAIL = 'admin@gerson.com'
$env:SMOKE_PASSWORD = 'Admin123!'
npm run smoke
Remove-Item Env:SMOKE_BASE_URL, Env:SMOKE_EMAIL, Env:SMOKE_PASSWORD
```

El smoke cubre health, login, mesas, productos, crear pedido, precio de
catálogo, cambios de estado, pago, mesa libre y dashboard. Al cierre de R3.3
pasa 23/23.

## Producción por imagen preconstruida

Para minimizar la caída se construye una imagen candidata, se verifica el
contexto y se despliega por digest (no se usa `cloudbuild.yaml`):

```powershell
gcloud builds submit --tag us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson:release-3c-candidate --quiet

gcloud artifacts docker images describe us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson:release-3c-candidate --format='value(image_summary.digest)'

gcloud run deploy polleria-gerson `
  --image us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson@sha256:<DIGEST> `
  --region us-central1 `
  --allow-unauthenticated --port 8080 `
  --memory 512Mi --cpu 1 `
  --concurrency 80 --timeout 300 `
  --max-instances 10 --min-instances 0 `
  --set-env-vars "NODE_ENV=production,NEXT_PUBLIC_APP_URL=https://polleria-gerson-674201269461.us-central1.run.app" `
  --set-secrets "DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,JWT_SECRET=JWT_SECRET:latest" `
  --quiet
```

Comprobar siempre:

```powershell
gcloud run services describe polleria-gerson --region us-central1 --format='value(status.latestReadyRevisionName,status.traffic[].percent)'
Invoke-WebRequest -Uri 'https://polleria-gerson-pg574j7ika-uc.a.run.app/api/health' -UseBasicParsing
```

No hay triggers de Cloud Build: un `git push` no despliega.

## Dónde retomar mañana

1. `git checkout release/3-arquitectura && git pull`
2. Elegir el siguiente módulo pendiente (recomendado: `cocina` o `mesas`).
3. Leer la ruta, extraer repositorio + servicio, dejar la ruta en auth + parseo + respuesta.
4. Mantener las llamadas `prisma.<modelo>.<método>` para no romper los tests que mockean `@/lib/prisma`.
5. Ejecutar jest, tsc y eslint.
6. Build de staging + smoke.
7. Al terminar el bloque, imagen candidata por digest a producción y verificación de health.

## Notas

- Staging usa base propia (`ep-noisy-river-ajrgu2ms`) con credenciales `STAGING_*`.
  El smoke deja pedidos pagados de prueba (#21, #22, #23 hasta ahora).
- Producción y staging tienen secretos distintos; la rotación de producción no afectó staging.
- Producción conserva datos reales; el último pedido validado por el usuario fue el #21.
- No pegar secretos en el chat ni en el repo; `.env*` están ignorados por Git.
