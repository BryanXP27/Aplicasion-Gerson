# R3 — Estado del refactor de arquitectura

**Última actualización:** 2026-12-02
**Rama de trabajo:** `release/3-arquitectura` (igual a `main`)
**Estado:** R3 completo y desplegado en producción.

## Objetivo

Migrar de rutas que hablan con Prisma a `app -> services -> repositories -> Prisma`,
sin cambiar comportamiento ni esquema. Prioridad: módulos que tocan dinero.

## Estado de los módulos

| Módulo | Estado | Servicio | Repositorios |
|---|---|---|---|
| Pedidos | ✅ desplegado | `lib/services/pedidos.service.ts` | `pedidos`, `productos`, `mesas`, `inventario` |
| Pagos | ✅ desplegado | `lib/services/pagos.service.ts` | `pedidos`, `ingresos`, `mesas` |
| Dashboard | ✅ desplegado | `lib/services/dashboard.service.ts` | `dashboard` |
| Finanzas (ingresos, gastos, presupuestos, resumen) | ✅ desplegado | `lib/services/finanzas.service.ts` | `ingresos`, `gastos`, `presupuestos` |
| Cocina, mesa activa, ticket delivery | ✅ desplegado | `lib/services/pedidos-consulta.service.ts` | `pedidos` |
| Mesas | ✅ desplegado | `lib/services/mesas.service.ts` | `mesas`, `pedidos` |
| Productos | ✅ desplegado | `lib/services/productos.service.ts` | `productos` |
| Usuarios | ✅ desplegado | `lib/services/usuarios.service.ts` | `usuarios` |
| Insumos | ✅ desplegado | `lib/services/insumos.service.ts` | `insumos` |
| Inventario de pollos | ✅ desplegado | `lib/services/inventario.service.ts` | `inventario` |

Solo `app/api/health/route.ts` y `app/api/auth/login/route.ts` importan Prisma
directamente; son infraestructura y quedaron fuera del alcance de R3.

## Producción

| Elemento | Valor |
|---|---|
| Revisión | `polleria-gerson-00024-mfb` (100% del tráfico) |
| Imagen | `…/polleria-gerson@sha256:6a2e2cd997a1a6cfe6b4c77e21077b7bc30b67b57b17c426944fb84d94286834` |
| Health | `200` · `database: connected` |
| Secretos | `DATABASE_URL`, `DIRECT_DATABASE_URL`, `JWT_SECRET` desde Secret Manager |
| URL | https://polleria-gerson-pg574j7ika-uc.a.run.app |

### Rollback

Volver a la revisión previa (R3.1 + R3.2 + dashboard/finanzas) con los mismos secretos:

```bash
gcloud run deploy polleria-gerson \
  --image us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson@sha256:df6f8ab5ff32e319848d9eaa62e0fe4edf1a09346367042e5ba1bc08bab965de \
  --region us-central1 \
  --set-secrets DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,JWT_SECRET=JWT_SECRET:latest
```

Imágenes anteriores:

- `sha256:98a893fdc82096f0ea9e5bedd417d42232abdde9570bf8694ade04c788e4160b` (pedidos + pagos)
- `sha256:d49913d2bea6f91e90699f0d953fb220c9ba449e751b9935c23d6e2c084ea8ce` (previa a R3)

## Validación usada

```powershell
# En PowerShell, `node` a secas apunta a un shim roto:
# usar `npm run …` o "C:\Program Files\nodejs\node.exe".

npx jest            # 66/66 en verde (17 suites) al cerrar R3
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
catálogo, cambios de estado, pago, mesa libre y dashboard. Al cerrar R3 pasa
23/23.

## Producción por imagen preconstruida

Para minimizar la caída se construye una imagen candidata, se verifica el
contexto y se despliega por digest (no se usa `cloudbuild.yaml`):

```powershell
gcloud builds submit --tag us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson:release-3x-candidate --quiet

gcloud artifacts docker images describe us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson:release-3x-candidate --format='value(image_summary.digest)'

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

## Próximos pasos sugeridos

1. Prueba funcional del usuario en producción (login, pedido, cobro, dashboard).
2. Opcional: mover `auth/login` a un servicio de autenticación.
3. Opcional R4: más pruebas de integración, métricas y limpieza de logs.

## Notas

- Staging usa base propia (`ep-noisy-river-ajrgu2ms`) con credenciales `STAGING_*`.
  El smoke deja pedidos pagados de prueba (#21 a #24 hasta ahora).
- Producción y staging tienen secretos distintos; la rotación de producción no afectó staging.
- Producción conserva datos reales; el último pedido validado por el usuario fue el #21.
- No pegar secretos en el chat ni en el repo; `.env*` están ignorados por Git.
