import { pedidosRepository } from "@/lib/repositories/pedidos.repository"

export class PedidoConsultaError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "PedidoConsultaError"
  }
}

const ESTADOS_FINALIZADOS = [
  "COMPLETADO",
  "Completado",
  "CANCELADO",
  "Cancelado",
  "SERVIDO",
  "PAGADO",
]

/** Pedidos del día que la cocina debe preparar. */
export async function listPedidosCocina() {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)

  const manana = new Date(hoy)
  manana.setDate(manana.getDate() + 1)

  const pedidosRaw = await pedidosRepository.findCocinaDelDia(hoy, manana)

  return pedidosRaw.map((pedido) => ({
    id: pedido.id_pedido.toString(),
    fecha: pedido.fecha_pedido,
    mesa: {
      id: pedido.mesas.id_mesa.toString(),
      numero: pedido.mesas.numero_mesa,
    },
    mesero: `${pedido.usuarios.nombre_user} ${pedido.usuarios.apellido_user}`,
    estado: pedido.estado_pedido,
    observaciones: pedido.observaciones || null,
    detalles: pedido.detallepedido.map((detalle) => ({
      id: detalle.id_detalle.toString(),
      producto: {
        id: detalle.id_produc?.toString() || "otro",
        nombre:
          detalle.nombre_produc_personalizado ||
          (detalle.productos ? detalle.productos.nombre_produc : "Producto"),
      },
      cantidad: detalle.cantidad,
      precioUnitario: parseFloat(detalle.precio_unitario.toString()),
      subtotal: parseFloat(detalle.subtotal.toString()),
    })),
  }))
}

/** Pedido abierto de una mesa, o null si la mesa no tiene ninguno. */
export async function getPedidoActivoMesa(mesaId: number) {
  const pedidoActivo = await pedidosRepository.findActiveByMesa(
    mesaId,
    ESTADOS_FINALIZADOS
  )

  if (!pedidoActivo) return null

  const total = pedidoActivo.detallepedido.reduce(
    (sum, detalle) => sum + Number(detalle.subtotal),
    0
  )

  return {
    id: pedidoActivo.id_pedido.toString(),
    id_mesa: pedidoActivo.id_mesa.toString(),
    id_user: pedidoActivo.id_user.toString(),
    estado: pedidoActivo.estado_pedido,
    fecha_creacion: pedidoActivo.fecha_pedido,
    total,
  }
}

/** Ticket HTML de un pedido de delivery. */
export async function getTicketDelivery(id: number) {
  const pedido = await pedidosRepository.findForTicketDelivery(id)

  if (!pedido) {
    throw new PedidoConsultaError("Pedido no encontrado", 404)
  }

  if (!pedido.pedido_delivery) {
    throw new PedidoConsultaError("Este pedido no es de delivery")
  }

  const total = pedido.detallepedido.reduce(
    (sum, detalle) => sum + Number(detalle.subtotal),
    0
  )

  const ticketHTML = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {
      font-family: monospace;
      font-size: 12px;
      margin: 0;
      padding: 10px;
      background: white;
      color: black;
      width: 80mm;
      line-height: 1.4;
    }
    .header {
      text-align: center;
      font-weight: bold;
      margin-bottom: 10px;
      font-size: 14px;
      border-bottom: 2px dashed #000;
      padding-bottom: 8px;
    }
    .section {
      margin-bottom: 10px;
      border-bottom: 1px dashed #000;
      padding-bottom: 8px;
    }
    .label {
      font-weight: bold;
      margin-bottom: 3px;
    }
    .value {
      margin-left: 10px;
      word-wrap: break-word;
    }
    .items {
      margin-top: 10px;
    }
    .item {
      margin-bottom: 5px;
      display: flex;
      justify-content: space-between;
    }
    .qty {
      text-align: right;
      width: 30px;
    }
    .total-section {
      text-align: right;
      font-weight: bold;
      font-size: 14px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 2px dashed #000;
    }
    .footer {
      text-align: center;
      margin-top: 10px;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <div class="header">TICKET DELIVERY</div>
  
  <div class="section">
    <div class="label">Pedido #${pedido.id_pedido}</div>
    <div class="label">Fecha:</div>
    <div class="value">${new Date(pedido.fecha_pedido || Date.now()).toLocaleString("es-PE")}</div>
  </div>

  <div class="section">
    <div class="label">CLIENTE</div>
    <div class="value">Nombre: ${pedido.pedido_delivery.nombre_cliente}</div>
    <div class="value">Teléfono: ${pedido.pedido_delivery.numero_telefono}</div>
    <div class="value">Dirección: ${pedido.pedido_delivery.direccion || "No especificada"}</div>
  </div>

  ${pedido.observaciones ? `
  <div class="section">
    <div class="label">OBSERVACIONES</div>
    <div class="value">${pedido.observaciones}</div>
  </div>
  ` : ""}

  ${pedido.pedido_delivery.notas ? `
  <div class="section">
    <div class="label">NOTAS DE DELIVERY</div>
    <div class="value">${pedido.pedido_delivery.notas}</div>
  </div>
  ` : ""}

  <div class="section">
    <div class="label">PRODUCTOS</div>
    <div class="items">
      ${pedido.detallepedido
        .map(
          (detalle) => `
        <div class="item">
          <span class="qty">${detalle.cantidad}x</span>
          <span>${detalle.nombre_produc_personalizado || (detalle.productos?.nombre_produc || "Producto")}</span>
          <span>S/ ${Number(detalle.subtotal).toFixed(2)}</span>
        </div>
      `
        )
        .join("")}
    </div>
  </div>

  <div class="total-section">
    TOTAL: S/ ${total.toFixed(2)}
  </div>

  <div class="footer">
    Mesero: ${pedido.usuarios.nombre_user} ${pedido.usuarios.apellido_user}
    <br>
    Impreso: ${new Date().toLocaleString("es-PE")}
  </div>
</body>
</html>
    `

  return {
    html: ticketHTML,
    pedidoId: pedido.id_pedido,
    cliente: pedido.pedido_delivery.nombre_cliente,
  }
}
