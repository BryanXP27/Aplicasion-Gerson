# Runbook: rollback en Cloud Run

Objetivo: volver rápido a una revisión estable si un despliegue falla.

## Señales para ejecutar rollback

- El paso de health check de Cloud Build falla.
- `/api/health` responde 5xx de forma sostenida.
- Aumento anómalo de errores 5xx o de latencia.
- Un flujo crítico (login, pedidos, pagos) deja de funcionar tras el despliegue.

## 1. Identificar la revisión anterior

```bash
gcloud run revisions list \
  --service polleria-gerson \
  --region us-central1 \
  --format='table(name,active,creationTimestamp)'
```

La revisión con tráfico actual es la que se está sirviendo. La inmediatamente anterior en la lista es el candidato a rollback.

## 2. Enviar el 100 % del tráfico a la revisión anterior

```bash
gcloud run services update-traffic polleria-gerson \
  --region us-central1 \
  --to-revisions=REVISION_ANTERIOR=100
```

El cambio de tráfico es inmediato y no requiere reconstruir la imagen.

## 3. Verificar

```bash
gcloud run services describe polleria-gerson --region us-central1 --format='value(status.url)'
curl -fsS "$(gcloud run services describe polleria-gerson --region us-central1 --format='value(status.url)')/api/health"
```

Repetir la verificación manual en producción: login, crear pedido, cocina, cobro y finanzas. El smoke automatizado (`npm run smoke`) no se ejecuta contra producción porque crea y cobra un pedido real; se usa en staging.

## 4. Si el problema es de base de datos

Un rollback de código no revierte una migración. Por eso las migraciones deben ser compatibles hacia atrás:

1. Detener el despliegue.
2. Volver el tráfico a la revisión anterior.
3. Evaluar si la migración requiere reversión manual con respaldo previo.
4. No borrar columnas ni tablas en el mismo release que deja de usarlas; esperar al siguiente.

## 5. Si el rollback de tráfico no basta

Desplegar explícitamente una imagen anterior identificable:

```bash
gcloud run deploy polleria-gerson \
  --image us-central1-docker.pkg.dev/PROYECTO/polleria-gerson/polleria-gerson:BUILD_ID_ANTERIOR \
  --region us-central1
```

Las imágenes se etiquetan con `$BUILD_ID`, por lo que cada build es recuperable.

## 6. Después del incidente

- Registrar causa raíz y si faltó una prueba.
- Agregar el caso al smoke test o a las pruebas automatizadas.
- Si se rotaron secretos, confirmar que la revisión estable los está leyendo.
- No volver a desplegar el cambio defectuoso sin una corrección verificada en staging.
