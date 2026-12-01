# Arquitectura del proyecto Pollería Gerson

## 1. Propósito y alcance

Pollería Gerson es una aplicación web para administrar operaciones de un restaurante: usuarios y roles, mesas, productos, pedidos, cocina, pagos, inventarios y finanzas. La aplicación concentra la interfaz y la API en un mismo proyecto Next.js y persiste la información en PostgreSQL.

Esta descripción se basa en los manifiestos y el código del repositorio. Cuando una propuesta del documento [ESPECIFICACION_DIAGRAMA_IA.md](./ESPECIFICACION_DIAGRAMA_IA.md) no coincide con lo que está configurado, se describe aquí lo que efectivamente aparece en el proyecto.

## 2. Vista general

La arquitectura es un **monolito web modular**: interfaz, endpoints y lógica de aplicación se despliegan como una aplicación Next.js. Los módulos de interfaz y los endpoints están organizados por funcionalidad, pero no hay un servicio backend independiente ni una capa de microservicios.

```mermaid
flowchart LR
    U[Personal del restaurante<br/>navegador web] --> UI[Interfaz React<br/>Next.js App Router]
    UI --> API[Route Handlers<br/>app/api]
    API -->|rutas protegidas| AUTH[Autenticación y roles<br/>JWT + cookies]
    AUTH --> ORM[Prisma Client]
    API -->|rutas públicas| ORM
    ORM --> DB[(PostgreSQL)]
    API --> OBS[Logs y métricas]
    OBS --> PROM[Prometheus]
    OBS --> LOKI[Loki]
    PROM --> GRAF[Grafana]
    LOKI --> GRAF
    GIT[GitHub] --> CI[GitHub Actions / Jenkins]
    CI --> BUILD[Build de Next.js<br/>imagen Docker]
    BUILD --> RUN[Cloud Run<br/>u otro entorno compatible]
    RUN --> DB
```

El diagrama es una vista lógica. GitHub Actions, Jenkins, Cloud Run y los archivos de Kubernetes representan flujos y opciones de automatización o despliegue presentes en el repositorio; no implican que todos estén activos simultáneamente en cada ambiente.

## 3. Tecnologías y herramientas

Las versiones indicadas a continuación son las declaradas en [package.json](../package.json), salvo que se indique otra fuente. Los prefijos `^` representan rangos de versión, no necesariamente la versión exacta instalada.

| Área | Tecnología | Uso |
|---|---|---|
| Lenguaje | TypeScript 5.9.3 | Tipado estático del frontend, API y módulos compartidos. |
| Runtime | Node.js 20.x | Runtime declarado por el proyecto y usado en las imágenes Docker. |
| Framework web | Next.js `^16.2.6` | Renderizado web, App Router y endpoints HTTP en `app/api`. |
| Interfaz | React 19.2.0 | Componentes y estado de la interfaz. |
| Estilos | Tailwind CSS 4.1.14, PostCSS | Estilos y procesamiento CSS. |
| Componentes | Radix UI y componentes del proyecto | Primitivas accesibles y controles reutilizables; la configuración de componentes está en [components.json](../components.json). |
| Iconos | Lucide React 0.544.0 | Iconografía de la interfaz. |
| Formularios y validación | React Hook Form, Zod 4, `@hookform/resolvers` | Captura y validación de datos en formularios. |
| Persistencia | PostgreSQL, Prisma ORM 5.22 | Base relacional, consultas tipadas, migraciones y generación del cliente. |
| Autenticación | `jose` 5, `bcryptjs` 2 | Firma/verificación JWT y hash/verificación de contraseñas. |
| Pruebas | Jest 30, ts-jest | Pruebas unitarias y de módulos/API seleccionados. |
| Calidad | ESLint 9, TypeScript | Revisión estática y comprobación de tipos. |
| Empaquetado | npm y Docker | Instalación reproducible con `npm ci` e imágenes de despliegue. |
| Métricas y logs | Prometheus, Grafana, Loki, Promtail, Alertmanager | Recolección y visualización cuando se despliega el stack de monitoreo. |
| Automatización | GitHub Actions, Jenkins y Google Cloud Build | Integración continua y, según el flujo utilizado, construcción y despliegue. |

### Herramientas que conviene distinguir

- El proyecto mantiene `package-lock.json` y sus scripts de instalación/CI usan `npm ci`; por tanto, npm es el gestor de paquetes observado en los flujos principales. Aunque existe una dependencia de desarrollo de pnpm, la especificación del diagrama no debe presentarlo como gestor principal.
- Next.js incorpora SWC para parte de la compilación. No se encontró una configuración independiente de SWC.
- La especificación del diagrama menciona Prettier, pero no aparece como dependencia ni como comando configurado en `package.json`.
- El manifiesto declara Node.js 20.x, mientras que los workflows de GitHub Actions inspeccionados seleccionan Node.js 24 y usan `--ignore-engines`. Conviene alinear ese requisito antes de considerar un solo runtime como estándar de todos los flujos.
- El entorno descrito para desarrollo incluye Windows y Visual Studio Code, pero no es un requisito de ejecución del producto: CI ejecuta en Ubuntu y la imagen Docker usa Linux Alpine.

## 4. Organización del código

| Directorio o archivo | Responsabilidad |
|---|---|
| [app/](../app/) | Páginas de la aplicación y endpoints de API del App Router. |
| [app/api/](../app/api/) | Route Handlers agrupados por dominio, por ejemplo autenticación, pedidos, productos, mesas, pagos e información financiera. |
| [components/](../components/) | Componentes de pantalla y controles de interfaz; incluye áreas como finanzas, pedidos, cocina e inventario. |
| [contexts/](../contexts/) | Contextos React compartidos, como el contexto de alertas. |
| [hooks/](../hooks/) | Hooks reutilizables de interfaz. |
| [lib/](../lib/) | Servicios compartidos de aplicación: acceso a Prisma, autenticación, autorización, validación, registro, métricas y utilidades. |
| [prisma/](../prisma/) | Esquema de datos, migraciones y datos iniciales. |
| [__tests__/](../__tests__/) | Pruebas Jest. |
| [monitoring/](../monitoring/) | Configuración de Prometheus, Grafana, Loki, Promtail y alertas. |
| [docker/](../docker/) y archivos `docker-compose*.yml` | Imágenes y composición de servicios para distintos entornos. |
| [k8s/](../k8s/) | Manifiestos de configuración, despliegue, servicio y secretos de Kubernetes. |
| [scripts/](../scripts/) | Tareas auxiliares de base de datos, salud y operaciones. |

La lógica de negocio se ejecuta principalmente en los handlers de `app/api`; las utilidades transversales se comparten desde `lib/`. Por ello, se trata de una separación por módulos y responsabilidades dentro de un mismo despliegue, no de capas o servicios independientes estrictamente separados.

## 5. Flujo de una solicitud

1. El usuario abre una página servida por Next.js; los componentes React presentan las funciones del sistema.
2. La interfaz solicita o envía información a un endpoint bajo `/api/...`.
3. El Route Handler aplica validaciones y, en los recursos protegidos, llama a la verificación de sesión y rol.
4. El handler consulta o modifica PostgreSQL mediante el cliente Prisma compartido.
5. Se devuelve una respuesta HTTP, habitualmente JSON, que la interfaz usa para actualizar la pantalla.
6. Las utilidades transversales pueden registrar eventos, contar métricas o medir duración de la solicitud.

Las reglas de operaciones sensibles pueden abarcar varias escrituras. Por ejemplo, la creación de pedidos registra detalles y descuenta existencias dentro de una transacción de Prisma, utilizando bloqueos de fila para las existencias controladas.

## 6. Módulos funcionales y entidades

El modelo persistente está definido en [prisma/schema.prisma](../prisma/schema.prisma). Contiene 17 modelos. Se agrupan aquí por propósito; algunos modelos financieros son registros independientes en el esquema y no tienen relaciones Prisma declaradas con otros modelos.

### Operación del restaurante

| Entidad | Propósito y relaciones declaradas |
|---|---|
| `usuarios` | Identidad, datos de contacto, credenciales con hash y rol. Un usuario puede registrar varios pedidos y gastos. |
| `mesas` | Número, capacidad y estado de la mesa. Una mesa puede asociarse a varios pedidos. |
| `pedidos` | Cabecera del pedido: usuario responsable, mesa, fecha, estado, observaciones, total y campos de auditoría/cancelación. Se relaciona con `usuarios`, `mesas`, sus detalles y, opcionalmente, un registro de delivery. |
| `detallepedido` | Líneas del pedido: producto opcional, nombre personalizado opcional, cantidad, precio, subtotal, notas y estado. Pertenece a un pedido; puede referenciar un producto. |
| `pedidos_delivery` | Datos de contacto y entrega asociados a un pedido. `id_pedido` es único, por lo que la relación con el pedido es uno a uno opcional desde la cabecera. |
| `productos` | Catálogo, precio, categoría, vencimiento y cantidad disponible. `controlar_stock` permite indicar si se descuenta stock al tomar pedidos. |
| `inventario_pollos` | Resumen diario de pollos y presas disponibles. La fecha es única en el esquema. |
| `detalle_pollos_pedido` | Cantidad de presas por tipo asociada operativamente a un pedido. El esquema actual no declara una relación Prisma explícita con `pedidos`. |
| `insumos` | Insumos, unidad de medida, stock actual/mínimo y vencimiento. No tiene relaciones declaradas en el esquema actual. |

### Finanzas y caja

| Entidad | Propósito |
|---|---|
| `ingresos` | Registro de ingresos por fecha, monto, categoría, cliente, pago y comprobante. |
| `gastos` | Registro de gastos y proveedor; se asocia a un usuario mediante `id_user`. |
| `facturas` | Facturas, fechas, cliente, montos, estado y método de pago. |
| `cuentas_por_cobrar` | Deudas de clientes, vencimientos y montos vencidos. |
| `cuentas_por_pagar` | Deudas a proveedores, saldo pendiente, vencimiento y método de pago. |
| `presupuestos` | Monto asignado y utilizado por categoría y periodo. |
| `movimientos_caja` | Entradas/salidas, concepto, monto y saldos anterior/nuevo. |

### Modelo legado y enums

- `detalle_pedidos` (con guion bajo) es un modelo separado del modelo operativo `detallepedido` (sin guion bajo). El esquema no declara relaciones de `detalle_pedidos` con pedidos o productos. No se debe asumir que ambos nombres representan la misma tabla o funcionalidad.
- El esquema define los enums `EstadoMesa`, `EstadoPedido`, `Rol` y `TipoFinanza`. Sin embargo, varios campos equivalentes en los modelos se declaran como `String`; por tanto, el enum describe valores de dominio, pero no restringe por sí solo todos esos campos a nivel de base de datos.
- El uso de `Decimal` en montos evita tratar los valores financieros como números de punto flotante en el modelo Prisma.

### Relaciones principales

```text
usuarios 1 ─── N pedidos
usuarios 1 ─── N gastos
mesas    1 ─── N pedidos
pedidos  1 ─── N detallepedido
productos 1 ── N detallepedido (producto opcional en cada línea)
pedidos  1 ─── 0..1 pedidos_delivery
```

Las restricciones de borrado varían según la relación: por ejemplo, el detalle de pedido se elimina en cascada con el pedido, el producto asociado al detalle puede quedar nulo si se elimina el producto y otras relaciones usan `NoAction`. Consultar las anotaciones `@relation` del esquema antes de cambiar comportamientos de eliminación.

## 7. Autenticación y autorización

- El inicio de sesión consulta el usuario por correo y compara la contraseña con el hash guardado mediante bcrypt.
- Tras autenticarse, se firma un JWT con `jose` (HS256) y expiración de 24 horas.
- El token se guarda en una cookie `httpOnly`, `SameSite=Lax` y con `Secure` habilitado en producción.
- `lib/middleware-auth.ts` comprueba la sesión y permite restringir endpoints según roles. Los roles del dominio son administrador, mesero, cocinero y cajero.
- `lib/validations/auth.ts` y Zod ofrecen utilidades de validación reutilizables; la validación concreta también puede residir en cada handler.
- `JWT_SECRET` debe configurarse como secreto seguro por ambiente. No incluir valores de credenciales, claves ni URLs con contraseñas en documentación o archivos versionados.

## 8. Persistencia y configuración de datos

PostgreSQL es el motor relacional. Prisma define el esquema, genera el cliente y ejecuta migraciones. Los archivos principales son:

- [prisma/schema.prisma](../prisma/schema.prisma): modelos, campos y relaciones.
- [prisma/migrations/](../prisma/migrations/): historial de cambios de base de datos.
- [prisma/seed.ts](../prisma/seed.ts): carga inicial de datos de ejemplo para desarrollo; revisar el script antes de ejecutarlo, pues limpia y vuelve a crear datos en varias tablas.
- [lib/prisma.ts](../lib/prisma.ts): instancia compartida del cliente Prisma.

Se contemplan `DATABASE_URL` para la conexión de aplicación y `DIRECT_DATABASE_URL` para operaciones como migraciones, que pueden requerir una conexión directa en lugar de un pooler. Los valores concretos se proporcionan en el ambiente de ejecución y no forman parte de esta documentación.

## 9. Observabilidad

- `lib/logger.ts` y el middleware de registro concentran utilidades de logging; Pino está listado como dependencia.
- `lib/metrics.ts` mantiene y expone métricas de aplicación, y `app/api/metrics/route.ts` proporciona el endpoint correspondiente.
- `app/api/health/route.ts` ofrece un endpoint de salud.
- La configuración en [monitoring/](../monitoring/) contempla Prometheus para recolectar métricas, Grafana para visualizarlas, Loki para logs, Promtail para enviarlos y Alertmanager para alertas.
- Hay archivos Compose para iniciar componentes de observabilidad, así como configuraciones de cAdvisor y Node Exporter. Esos servicios auxiliares no son dependencias necesarias para ejecutar la aplicación básica.

## 10. Pruebas y automatización

Los comandos declarados en [package.json](../package.json) incluyen:

```bash
npm run dev       # desarrollo
npm run build     # genera Prisma y compila Next.js
npm start         # inicia la compilación de producción
npm run lint      # ESLint
npm test          # Jest
npm run db:generate
npm run db:migrate
npm run db:deploy
npm run db:seed
```

En `.github/workflows/` existen:

- `ci.yml`: instala dependencias, genera Prisma, ejecuta lint, pruebas y build en cambios a `main`.
- `codeql.yml`: análisis CodeQL para JavaScript/TypeScript.
- `db-check.yml`: comprobación manual o programada de conexión a PostgreSQL usando secretos del workflow.

También existe un pipeline declarativo de Jenkins en [Jenkinsfile](../Jenkinsfile), con instalación, generación de Prisma, compilación, lint, auditoría de dependencias, pruebas y archivado de artefactos. Hay variantes adicionales `Jenkinsfile.*`.

**Nota sobre calidad en CI:** el workflow `ci.yml` contiene `npm run lint || true`, lo que permite que el job continúe aunque ESLint reporte errores. Por ello, su presencia no garantiza actualmente que el lint sea una condición bloqueante. El mismo workflow instala Node.js 24, aunque `package.json` declara Node.js 20.x.

## 11. Contenedores y despliegue

### Docker y desarrollo local

- El [Dockerfile](../Dockerfile) utiliza imágenes de Node.js 20 sobre Alpine, genera Prisma, compila Next.js y ejecuta la aplicación como usuario sin privilegios.
- El contenedor final configura el puerto 8080.
- [docker-compose.yml](../docker-compose.yml) describe una composición que incluye PostgreSQL 16, la aplicación y servicios de observabilidad.
- [docker-compose.neon.yml](../docker-compose.neon.yml) y [docker-compose.jenkins.yml](../docker-compose.jenkins.yml) ofrecen configuraciones para otros flujos.

### Cloud Build y Cloud Run

[cloudbuild.yaml](../cloudbuild.yaml) define una secuencia para construir la imagen, publicarla en Artifact Registry y desplegarla en Cloud Run. [DEPLOY_GCP.md](../DEPLOY_GCP.md) documenta ese entorno, con PostgreSQL externo como opción de base de datos. El archivo de Cloud Build debe revisarse para que las variables sensibles se suministren desde Secret Manager y no queden guardadas en texto plano en la configuración versionada.

Los secretos y credenciales de despliegue deben gestionarse mediante Secret Manager o mecanismos seguros equivalentes, no incrustarse en YAML versionado, comandos de build o documentación. Antes de usar cualquier configuración de despliegue, verificar que sus valores sensibles estén externalizados.

### Kubernetes

El directorio [k8s/](../k8s/) incluye manifiestos de Kubernetes. Su presencia demuestra que existe configuración para ese tipo de entorno, pero no que sea el destino de producción activo.

## 12. Diferencias relevantes frente a la especificación del diagrama

La especificación es una guía visual útil, pero algunas etiquetas no reflejan los manifiestos actuales:

| En la especificación | Evidencia actual en el repositorio |
|---|---|
| Next.js 15 | `package.json` declara Next.js `^16.2.6`. |
| React 19 | `package.json` declara React 19.2.0. |
| TypeScript 5.9 | Declarado como 5.9.3. |
| Node.js 20 | `package.json` y Dockerfile usan la línea 20; GitHub Actions configura Node.js 24. |
| pnpm como herramienta principal | Los scripts principales y los workflows usan npm y `package-lock.json`. |
| PostgreSQL y Docker | Ambos están configurados; Compose local usa PostgreSQL 16 y el despliegue descrito puede usar una base externa. |
| GitHub Actions y Jenkins | Hay workflows de GitHub Actions y pipelines Jenkins en el repositorio. |
| Prettier | No está declarado en el manifiesto actual; ESLint sí está configurado. |
| Despliegue Docker Hub | El flujo Cloud Build configura Artifact Registry y Cloud Run. No asumir Docker Hub como registro activo. |
| Entorno Windows | Es un entorno de desarrollo contemplado, pero CI ejecuta en Ubuntu y producción en contenedores Linux. |

## 13. Archivos de referencia

- [package.json](../package.json): versiones, scripts y dependencias.
- [prisma/schema.prisma](../prisma/schema.prisma): modelo de datos.
- [next.config.mjs](../next.config.mjs): configuración de Next.js y encabezados HTTP.
- [tsconfig.json](../tsconfig.json): configuración de TypeScript.
- [Dockerfile](../Dockerfile), [docker-compose.yml](../docker-compose.yml): contenedores.
- [Jenkinsfile](../Jenkinsfile), [.github/workflows/](../.github/workflows/): automatización.
- [monitoring/](../monitoring/): configuración de observabilidad.
- [ESPECIFICACION_DIAGRAMA_IA.md](./ESPECIFICACION_DIAGRAMA_IA.md): guía para generar el diagrama visual.
