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

Smoke test manual mínimo:

1. Iniciar sesión con un usuario real.
2. Crear un pedido en una mesa.
3. Avanzar el pedido en cocina hasta `SERVIDO`.
4. Cobrar en pagos y confirmar que la mesa queda libre.
5. Verificar el ingreso en finanzas.

## 6. Rollback

Ver [RUNBOOK_ROLLBACK.md](RUNBOOK_ROLLBACK.md). Resumen:

```bash
gcloud run revisions list --service polleria-gerson --region us-central1
gcloud run services update-traffic polleria-gerson \
  --region us-central1 \
  --to-revisions=REVISION_ANTERIOR=100
```

## 7. Rotación de credenciales

Si una credencial estuvo alguna vez en texto plano (commits, archivos, capturas):

1. Rotar la contraseña en Neon.
2. Crear una nueva versión en `DATABASE_URL` y `DIRECT_DATABASE_URL`.
3. Rotar `JWT_SECRET` (invalida las sesiones activas; los usuarios vuelven a iniciar sesión).
4. Desplegar una nueva revisión.
5. Confirmar el health check.

## 8. Notas de seguridad

- El servicio es público (`--allow-unauthenticated`) porque la interfaz lo requiere; la protección de datos se hace en la API con sesión y rol.
- No usar `deploy.cmd` ni scripts con credenciales incrustadas.
- Restringir quién puede desplegar y administrar el servicio con IAM.
- Mantener `DIRECT_DATABASE_URL` solo para migraciones.
