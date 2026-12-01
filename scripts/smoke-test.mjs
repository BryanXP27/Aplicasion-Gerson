#!/usr/bin/env node
/**
 * Smoke test HTTP contra una instancia desplegada (staging).
 *
 * Uso:
 *   SMOKE_BASE_URL=https://polleria-gerson-staging-...run.app \
 *   SMOKE_EMAIL=admin@ejemplo.com \
 *   SMOKE_PASSWORD='...' \
 *   npm run smoke
 *
 * Seguridad:
 * - Se niega a ejecutarse contra el host de producción salvo que se defina
 *   SMOKE_ALLOW_PRODUCTION=1.
 * - Crea un pedido real y lo cobra. Usar solo en staging o en una base de prueba.
 */

const PRODUCTION_HOST = "polleria-gerson-674201269461.us-central1.run.app"
const TIMEOUT_MS = 20000

const baseUrl = (process.env.SMOKE_BASE_URL || "").replace(/\/+$/, "")
const email = process.env.SMOKE_EMAIL
const password = process.env.SMOKE_PASSWORD

function abort(message, details) {
  console.error(`\n✗ ${message}`)
  if (details !== undefined) {
    console.error(typeof details === "string" ? details : JSON.stringify(details, null, 2))
  }
  process.exit(1)
}

function check(condition, message, details) {
  if (!condition) abort(message, details)
  console.log(`✓ ${message}`)
}

if (!baseUrl) {
  abort("Define SMOKE_BASE_URL con la URL del servicio de staging.")
}
if (baseUrl.includes(PRODUCTION_HOST) && process.env.SMOKE_ALLOW_PRODUCTION !== "1") {
  abort(
    "La URL apunta a producción. Este test crea y cobra un pedido real. " +
      "Usa staging o define SMOKE_ALLOW_PRODUCTION=1 si de verdad quieres ejecutarlo allí."
  )
}
if (!email || !password) {
  abort("Define SMOKE_EMAIL y SMOKE_PASSWORD con un usuario Admin de prueba.")
}

let cookie = ""

async function api(path, { method = "GET", body } = {}) {
  const headers = {}
  if (cookie) headers.Cookie = cookie
  if (body !== undefined) headers["Content-Type"] = "application/json"

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })

  const setCookies =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : []

  for (const raw of setCookies) {
    const match = raw.match(/token=([^;]+)/)
    if (match) cookie = `token=${match[1]}`
  }

  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }

  return { response, data }
}

function resumenPedido(pedido) {
  const detalles = Array.isArray(pedido?.detallepedido) ? pedido.detallepedido : []
  const total = detalles.reduce((sum, detalle) => sum + Number(detalle.subtotal || 0), 0)
  return { detalles, total }
}

console.log(`Smoke test contra ${baseUrl}\n`)

const health = await api("/api/health")
check(
  health.response.ok && health.data?.status === "healthy",
  "health check responde healthy",
  health.data
)
check(health.data?.database === "connected", "base de datos conectada", health.data)

const login = await api("/api/auth/login", {
  method: "POST",
  body: { email, password },
})
check(login.response.ok && login.data?.success, "login con usuario de prueba", login.data)
check(Boolean(cookie), "cookie de sesión recibida")

const session = await api("/api/auth/session")
check(session.response.ok && Boolean(session.data?.session), "sesión activa", session.data)

const mesas = await api("/api/mesas")
check(mesas.response.ok && Array.isArray(mesas.data), "listar mesas", mesas.data)

const mesa = mesas.data.find(
  (item) => Number(item.numero) > 0 && String(item.estado).toLowerCase() === "libre"
)
check(Boolean(mesa), "hay una mesa libre para la prueba", mesas.data)

const productos = await api("/api/productos")
check(productos.response.ok && Array.isArray(productos.data), "listar productos", productos.data)

const producto = productos.data.find(
  (item) =>
    Number(item.precio) > 0 &&
    (item.controlarStock === false || Number(item.stock) > 0)
)
check(Boolean(producto), "hay un producto con precio y disponibilidad", productos.data)

const precioCatalogo = Number(producto.precio)
const precioManipulado = 0.01

const creado = await api("/api/pedidos", {
  method: "POST",
  body: {
    mesaId: mesa.id,
    tipoServicio: "mesa",
    detalles: [
      {
        productoId: producto.id,
        cantidad: 1,
        // El servidor debe ignorar este precio y usar el del catálogo.
        precioUnitario: precioManipulado,
      },
    ],
    presasPollo: { pechos: 0, piernas: 0 },
  },
})
check(creado.response.ok, "crear pedido", creado.data)

const pedidoId = creado.data?.id
check(Boolean(pedidoId), "el pedido tiene id", creado.data)

const pedido = await api(`/api/pedidos/${pedidoId}`)
check(pedido.response.ok, "leer el pedido creado", pedido.data)

const { detalles, total } = resumenPedido(pedido.data)
check(detalles.length > 0, "el pedido tiene detalles", pedido.data)
check(
  Number(detalles[0].precio_unitario) === precioCatalogo,
  `el servidor usó el precio del catálogo (${precioCatalogo}) e ignoró el enviado (${precioManipulado})`,
  detalles[0]
)
check(total === precioCatalogo, "el total del pedido salió del servidor", { total, precioCatalogo })

for (const estado of ["EN_PROCESO", "LISTO_PARA_RECOGER", "SERVIDO"]) {
  const cambio = await api(`/api/pedidos/${pedidoId}`, {
    method: "PUT",
    body: { estado },
  })
  check(
    cambio.response.ok && String(cambio.data?.estado).toUpperCase() === estado,
    `cambiar estado a ${estado}`,
    cambio.data
  )
}

const pago = await api(`/api/pagos/${pedidoId}`, {
  method: "POST",
  body: {
    nombreCliente: "Smoke Test",
    dniCliente: "99999999",
    tipoComprobante: "boleta",
    total,
  },
})
check(pago.response.ok && pago.data?.success, "procesar el pago", pago.data)
check(Number(pago.data?.pedido?.total) === total, "el monto cobrado coincide con el pedido", pago.data)

const pagado = await api(`/api/pedidos/${pedidoId}`)
check(
  String(pagado.data?.estado).toUpperCase() === "PAGADO",
  "el pedido queda en estado PAGADO",
  pagado.data
)

const mesasDespues = await api("/api/mesas")
const mesaDespues = Array.isArray(mesasDespues.data)
  ? mesasDespues.data.find((item) => item.id === mesa.id)
  : null
check(
  String(mesaDespues?.estado).toLowerCase() === "libre",
  "la mesa queda libre después del cobro",
  mesaDespues
)

const dashboard = await api("/api/dashboard")
check(
  dashboard.response.ok && Number(dashboard.data?.ventasHoy) >= total,
  "el dashboard refleja la venta del día",
  dashboard.data
)

console.log(`\nSmoke test OK. Pedido #${pedidoId} por S/ ${total.toFixed(2)}.`)
console.log("Nota: queda un pedido pagado de prueba en la base usada por el smoke test.")
