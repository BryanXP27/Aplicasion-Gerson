# Despliegue en Google Cloud Run

Producción: servicio `polleria-gerson` en `us-central1`, imagen en Artifact Registry y base PostgreSQL en Neon.

## 1. Prerrequisitos

- Proyecto de Google Cloud con facturación habilitada.
- `gcloud` autenticado y con el proyecto seleccionado.
- APIs habilitadas:

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
```

- Repositorio de imágenes (una sola vez):

```bash
gcloud artifacts repositories create polleria-gerson \
  --repository-format=docker \
  --location=us-central1
```

## 2. Secretos en Secret Manager

No se guardan credenciales en el repositorio ni en `cloudbuild.yaml`. Crear los secretos una sola vez:

```bash
# Reemplazar los valores entre comillas por los reales. No dejar historial de shell con secretos.
printf '%s' 'postgresql://USUARIO:CLAVE@HOST-POOLER/neondb?sslmode=require&pgbouncer=true' \
  | gcloud secrets create DATABASE_URL --data-file=-

printf '%s' 'postgresql://USUARIO:CLAVE@HOST/neondb?sslmode=require' \
  | gcloud secrets create DIRECT_DATABASE_URL --data-file=-

# Secreto aleatorio de al menos 32 caracteres
openssl rand -base64 48 \
  | gcloud secrets create JWT_SECRET --data-file=-
```

Para actualizar un secreto existente:

```bash
printf '%s' 'nuevo-valor' | gcloud secrets versions add NOMBRE_DEL_SECRETO --data-file=-
```

Permisos: la cuenta de servicio que ejecuta Cloud Run necesita leer los secretos.

```bash
PROJECT_NUMBER=$(gcloud projects describe "$(gcloud config get-value project)" --format='value(projectNumber)')
gcloud secrets add-iam-policy-binding DATABASE_URL \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
# Repetir para DIRECT_DATABASE_URL y JWT_SECRET
```

La cuenta de servicio de Cloud Build necesita, además, permisos para publicar imágenes y desplegar (`roles/run.admin`, `roles/iam.serviceAccountUser`, `roles/artifactregistry.writer`).

## 3. Despliegue

Requisito: el release ya pasó por staging (sección 3.1) con el smoke test en verde.

```bash
gcloud builds submit --config cloudbuild.yaml
```

El pipeline:

1. Construye la imagen con dos etiquetas: `$BUILD_ID` (inmutable) y `latest`.
2. Publica ambas en Artifact Registry.
3. Despliega en Cloud Run usando la etiqueta `$BUILD_ID`.
4. Inyecta `DATABASE_URL`, `DIRECT_DATABASE_URL` y `JWT_SECRET` desde Secret Manager.
5. Verifica `GET /api/health` y falla si la base de datos no responde.

Si el paso de health falla, Cloud Run conserva la revisión anterior. No se pierde el servicio.

## 3.1 Staging antes de producción

Nunca se prueba un release directamente contra la base de producción. El staging tiene **servicio, base de datos y secretos propios**; la imagen no contiene archivos `.env` (están en `.dockerignore`), así que no puede heredar la configuración de producción.

### a. Crear una rama de Neon

En la consola de Neon: **Branches → New branch**, a partir de la rama principal. La rama es una copia aislada; los cambios del smoke test no afectan producción.

La rama hereda los datos de producción. Eso no es un problema: el seed borra los datos de la rama y carga los de demostración, siempre que se ejecute contra la cadena de la rama. Nunca se debe ejecutar contra la cadena de producción.

Opcional: si quieres que la rama arranque sin datos históricos ni secuencias heredadas, reinicia el esquema antes de migrar:

```sql
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
```

Usar la cadena de conexión **de la rama**, no la de producción. El host incluye un identificador de rama distinto.

### b. Crear los secretos de staging

```bash
printf '%s' 'postgresql://USUARIO:CLAVE@HOST-POOLER/neondb?sslmode=require&pgbouncer=true' \
  | gcloud secrets create STAGING_DATABASE_URL --data-file=-

printf '%s' 'postgresql://USUARIO:CLAVE@HOST/neondb?sslmode=require' \
  | gcloud secrets create STAGING_DIRECT_DATABASE_URL --data-file=-

openssl rand -base64 48 \
  | gcloud secrets create STAGING_JWT_SECRET --data-file=-
```

```bash
PROJECT_NUMBER=$(gcloud projects describe "$(gcloud config get-value project)" --format='value(projectNumber)')
for secret in STAGING_DATABASE_URL STAGING_DIRECT_DATABASE_URL STAGING_JWT_SECRET; do
  gcloud secrets add-iam-policy-binding "$secret" \
    --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done
```

`STAGING_JWT_SECRET` debe ser distinto de `JWT_SECRET`: las sesiones de staging no deben ser válidas en producción.

### c. Preparar la base de staging

```bash
DIRECT_DATABASE_URL='postgresql://...rama...' npx prisma migrate deploy
DATABASE_URL='postgresql://...rama...' npm run db:seed
```

Si guardaste las dos URLs en `.env.staging` (archivo local ignorado por Git), puedes usar:

```bash
npx dotenv -e .env.staging -- npx prisma migrate deploy
npx dotenv -e .env.staging -- npm run db:seed
```

El seed crea usuarios y productos de demostración (por ejemplo `admin@gerson.com` / `Admin123!`). Son credenciales de staging, no de producción. El seed borra los datos de la base a la que apunta y se niega a ejecutarse con `NODE_ENV=production` salvo que se defina `ALLOW_PROD_SEED=1`.

### d. Desplegar staging

```bash
gcloud builds submit --config cloudbuild.staging.yaml
```

Despliega el servicio `polleria-gerson-staging` con sus propios secretos y verifica `/api/health`.

### e. Ejecutar el smoke test

```bash
SMOKE_BASE_URL="$(gcloud run services describe polleria-gerson-staging \
  --region us-central1 --format='value(status.url)')" \
SMOKE_EMAIL='admin@gerson.com' \
SMOKE_PASSWORD='Admin123!' \
npm run smoke
```

En PowerShell:

```powershell
$env:SMOKE_BASE_URL = gcloud run services describe polleria-gerson-staging --region us-central1 --format='value(status.url)'
$env:SMOKE_EMAIL = 'admin@gerson.com'
$env:SMOKE_PASSWORD = 'Admin123!'
npm run smoke
```

El script (`scripts/smoke-test.mjs`) recorre el flujo real y falla si algo no responde:

1. `/api/health` sano y base conectada.
2. Login y sesión.
3. Listar mesas y productos.
4. Crear un pedido enviando un `precioUnitario` manipulado (0.01) y comprobar que el servidor usa el precio del catálogo.
5. Avanzar el pedido a `SERVIDO`.
6. Cobrar; verificar el monto, el estado `PAGADO` y que la mesa queda libre.
7. Confirmar que el dashboard refleja la venta.

Se niega a correr contra el host de producción salvo que se defina `SMOKE_ALLOW_PRODUCTION=1`. Deja un pedido pagado de prueba en la base de staging.

### f. Limpiar

Cuando el release esté validado, se puede borrar la rama de Neon y, si ya no se usa, el servicio:

```bash
gcloud run services delete polleria-gerson-staging --region us-central1
```

## 4. Migraciones de base de datos

El contenedor **no** ejecuta migraciones al iniciar. Aplicarlas antes del despliegue, desde una máquina con acceso a Neon:

```bash
DIRECT_DATABASE_URL='postgresql://...' npx prisma migrate deploy
```

Regla: las migraciones deben ser compatibles hacia atrás (expandir, desplegar, luego contraer) para que la revisión anterior siga funcionando durante un rollback.

## 5. Verificación posterior

```bash
URL=$(gcloud run services describe polleria-gerson --region us-central1 --format='value(status.url)')
curl -fsS "$URL/api/health"
```

Después de verificar el health check, repetir el flujo crítico en la interfaz con un usuario real:

1. Iniciar sesión.
2. Crear un pedido en una mesa.
3. Avanzar el pedido en cocina hasta `SERVIDO`.
4. Cobrar en pagos y confirmar que la mesa queda libre.
5. Verificar el ingreso en finanzas.

El mismo flujo está automatizado en `scripts/smoke-test.mjs` y se ejecuta contra staging antes del despliegue (sección 3.1). Contra producción no se ejecuta porque crea y cobra un pedido real.

## 6. Rollback

Ver [RUNBOOK_ROLLBACK.md](RUNBOOK_ROLLBACK.md). Resumen:

```bash
gcloud run revisions list --service polleria-gerson --region us-central1
gcloud run services update-traffic polleria-gerson \
  --region us-central1 \
  --to-revisions=REVISION_ANTERIOR=100
```

Ese rollback solo sirve mientras los secretos no hayan cambiado. **Después de rotar la contraseña de Neon o `JWT_SECRET`, la revisión anterior ya no puede conectar** porque tiene la credencial vieja. En ese caso el rollback es redesplegar la **imagen anterior** con los **secretos nuevos**:

```bash
gcloud run deploy polleria-gerson \
  --image us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson@sha256:DIGEST_ANTERIOR \
  --region us-central1 \
  --set-secrets DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,JWT_SECRET=JWT_SECRET:latest
```

## 7. Rotación de credenciales

Si una credencial estuvo alguna vez en texto plano (commits, archivos, capturas):

1. Rotar la contraseña en Neon (rama `main`).
2. Crear una nueva versión en `DATABASE_URL` y `DIRECT_DATABASE_URL` con la URL pooled y la directa nuevas.
3. Rotar `JWT_SECRET` (invalida las sesiones activas; los usuarios vuelven a iniciar sesión).
4. Desplegar una nueva revisión.
5. Confirmar el health check.

La rotación de la contraseña en Neon corta producción en el acto, porque la revisión en ejecución tiene la credencial anterior. Para reducir la caída a 2–3 minutos:

1. **Antes de la ventana**, construir y publicar la imagen candidata sin desplegarla:
   `gcloud builds submit --tag us-central1-docker.pkg.dev/polleria-gerson/polleria-gerson/polleria-gerson:release-candidate`
2. **En la ventana**: rotar la contraseña, actualizar los dos secretos y desplegar por **digest** (no por `latest`):
   `gcloud run deploy polleria-gerson --image ...@sha256:DIGEST --region us-central1 --set-secrets DATABASE_URL=DATABASE_URL:latest,DIRECT_DATABASE_URL=DIRECT_DATABASE_URL:latest,JWT_SECRET=JWT_SECRET:latest`
3. Verificar `/api/health`, iniciar sesión y cobrar un pedido real.
4. Si algo falla, redesplegar la imagen anterior con los secretos nuevos (sección 6).

Guardar las URLs rotadas en un archivo local ignorado por Git (por ejemplo `.env.prod.new`) mientras dura la ventana y borrarlo al terminar. No pegar secretos en el chat ni dejarlos en el historial del shell.

## 8. Notas de seguridad

- El servicio es público (`--allow-unauthenticated`) porque la interfaz lo requiere; la protección de datos se hace en la API con sesión y rol.
- No usar `deploy.cmd` ni scripts con credenciales incrustadas.
- Restringir quién puede desplegar y administrar el servicio con IAM.
- Mantener `DIRECT_DATABASE_URL` solo para migraciones.
