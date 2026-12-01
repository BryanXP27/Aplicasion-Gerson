# Arquitectura del proyecto Pollería Gerson

## 1. Propósito

Pollería Gerson es una aplicación web para administrar la operación de un restaurante: usuarios y roles, mesas, productos, pedidos, cocina, pagos, inventario y finanzas. Interfaz y API conviven en un mismo proyecto Next.js y la persistencia es PostgreSQL.

El proyecto es un **monolito web modular**: hay separación por dominios y responsabilidades, pero no microservicios ni un backend independiente.

## 2. Vista general

```mermaid
flowchart LR
    U[Personal del restaurante] --> UI[Interfaz React<br/>Next.js App Router]
    UI --> API[Route Handlers<br/>app/api]
    API --> AUTH[Sesión y roles<br/>JWT + cookies]
    AUTH --> ORM[Prisma Client]
    API --> ORM
    ORM --> DB[(PostgreSQL / Neon)]
    GIT[GitHub] --> CI[GitHub Actions]
    GIT --> CB[Cloud Build]
    CB --> AR[Artifact Registry]
    AR --> RUN[Cloud Run]
    RUN --> DB
```

- **Producción:** Cloud Build construye la imagen, la publica en Artifact Registry y despliega en Cloud Run. Los secretos se leen de Secret Manager.
- **Base de datos:** Neon PostgreSQL, con conexión agrupada para la aplicación y conexión directa para migraciones.
- **CI:** GitHub Actions ejecuta tipos, lint, pruebas y build.

## 3. Tecnologías

| Área | Tecnología |
|---|---|
| Lenguaje | TypeScript 5.9 |
| Runtime | Node.js 20 |
| Framework | Next.js 16 (App Router) |
| Interfaz | React 19, Tailwind CSS 4, Radix UI, Lucide |
| Formularios | React Hook Form, Zod |
| Persistencia | PostgreSQL, Prisma ORM 5.22 |
| Autenticación | `jose` (JWT), `bcryptjs` |
| Pruebas | Jest + ts-jest |
| Calidad | ESLint 9, `tsc --noEmit` |
| Despliegue | Docker, Cloud Build, Artifact Registry, Cloud Run |

## 4. Organización del código

| Ruta | Responsabilidad |
|---|---|
| `app/` | Páginas y Route Handlers del App Router |
| `app/api/` | Endpoints por dominio: auth, pedidos, productos, mesas, pagos, finanzas, inventario |
| `components/` | Componentes de pantalla y controles de interfaz |
| `components/ui/` | Componentes base reutilizables (una sola copia) |
| `contexts/` | Contextos React compartidos (alertas) |
| `hooks/` | Hooks reutilizables |
| `lib/` | Prisma, autenticación, autorización, métricas, validación y utilidades |
| `prisma/` | Esquema, migraciones y seed de desarrollo |
| `__tests__/` | Pruebas Jest |
| `scripts/` | Tareas auxiliares de base de datos y verificación |
| `docs/` | Arquitectura, despliegue, rollback y boletas |
| `docker-compose.yml` | PostgreSQL + aplicación para desarrollo local |

## 5. Flujo de una solicitud

1. El usuario abre una página servida por Next.js.
2. La interfaz llama a un endpoint bajo `/api/...`.
3. El Route Handler valida datos y, en rutas protegidas, verifica sesión y rol.
4. El handler consulta o modifica PostgreSQL con Prisma.
5. Se devuelve JSON y la interfaz actualiza la pantalla.

Las operaciones sensibles usan transacciones. La creación de pedidos registra detalles y descuenta existencias dentro de una misma transacción.

## 6. Modelo de datos

Definido en `prisma/schema.prisma`. Contiene **17 modelos**:

- **Operación:** `usuarios`, `mesas`, `pedidos`, `detallepedido`, `pedidos_delivery`, `productos`, `inventario_pollos`, `detalle_pollos_pedido`, `insumos`.
- **Finanzas:** `ingresos`, `gastos`, `facturas`, `cuentas_por_cobrar`, `cuentas_por_pagar`, `presupuestos`, `movimientos_caja`.
- **Auditoría operativa:** `detalle_pedidos`.

Los enums `EstadoMesa`, `EstadoPedido`, `Rol` y `TipoFinanza` están declarados, pero las columnas correspondientes se almacenan como texto. Alinear el esquema con los enums es parte de la deuda técnica pendiente.

## 7. Autenticación y seguridad

- Login con correo y contraseña; la contraseña se verifica con `bcrypt`.
- La sesión se guarda en una cookie `httpOnly` con JWT firmado (HS256, 24 h).
- `JWT_SECRET` es obligatorio en producción; si falta, la aplicación no firma sesiones.
- El login aplica límite de intentos por IP y por combinación IP/correo.
- Las rutas protegidas verifican sesión y, cuando corresponde, rol.
- No hay usuarios con contraseña fija ni rutas de rescate.

## 8. Estado actual y deuda técnica conocida

Ya resuelto:

- El precio de catálogo se resuelve en el servidor; el cliente no puede alterarlo.
- La boleta desglosa el IGV incluido en el precio, sin duplicarlo.
- Existe un solo endpoint de pago, transaccional y con protección contra doble cobro.
- El dashboard usa la categoría `Ventas` y cuenta solo pedidos activos del día.
- El reporte de registros filtra por rango de fechas en el servidor.

Pendiente:

- Los enums están declarados en Prisma, pero las columnas se almacenan como texto. Alinearlos requiere migración.
- La protección de páginas es del lado del cliente; conviene añadir verificación en el servidor.
- La edición de detalles de un pedido ajusta stock con diferencias netas; falta una prueba de concurrencia dedicada.
- El comprobante es un ticket interno, no un comprobante electrónico tributario validado por SUNAT.

## 9. Arquitectura objetivo (3 capas)

La evolución prevista separa, sin cambiar el despliegue:

```text
app/                    Presentación y Route Handlers delgados
lib/server/domain       Tipos, enums y errores de negocio
lib/server/services     Reglas de negocio y transacciones
lib/server/repositories Acceso a Prisma
lib/server/validation   Esquemas Zod
lib/server/auth         Sesión y autorización
lib/shared              Utilidades isomórficas
```

Regla de dependencia: `app -> services -> repositories -> Prisma`. Los componentes no calculan dinero ni reglas de negocio; envían datos y muestran resultados.

## 10. CI/CD

`cloudbuild.yaml`:

1. Construye la imagen con etiqueta inmutable (`$BUILD_ID`) y `latest`.
2. Publica en Artifact Registry.
3. Despliega en Cloud Run con secretos de Secret Manager.
4. Verifica `/api/health`.

`.github/workflows/ci.yml` ejecuta en cada cambio a `main`: `prisma generate`, `tsc --noEmit`, lint bloqueante, Jest y build.

Las migraciones se aplican manualmente con `prisma migrate deploy` antes del despliegue; el contenedor no las ejecuta al iniciar. Ver [DESPLIEGUE_GCP.md](DESPLIEGUE_GCP.md) y [RUNBOOK_ROLLBACK.md](RUNBOOK_ROLLBACK.md).

## 11. Referencias

- `package.json`: versiones y scripts.
- `prisma/schema.prisma`: modelo de datos.
- `next.config.mjs`: configuración de Next.js y cabeceras.
- `Dockerfile`: imagen de producción.
- `cloudbuild.yaml`: pipeline de despliegue.
- `docs/BOLETAS.md`: detalle del comprobante de pago.
