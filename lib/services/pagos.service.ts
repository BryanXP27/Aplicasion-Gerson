import { prisma } from "@/lib/prisma"
import { computeTotal } from "@/lib/shared/money"
import { ingresosRepository } from "@/lib/repositories/ingresos.repository"
import { mesasRepository } from "@/lib/repositories/mesas.repository"
import { pedidosRepository } from "@/lib/repositories/pedidos.repository"

export class PaymentError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "PaymentError"
  }
}

export class PaymentConflictError extends PaymentError {
  constructor(message = "El pedido ya fue pagado o cambió de estado. Actualiza la lista.") {
    super(message, 409)
  }
}

const ESTADO_SERVIDO = "SERVIDO"
const ESTADO_PAGADO = "PAGADO"
const ESTADO_MESA_LIBRE = "Libre"

export type ProcesarPagoInput = {
  nombreCliente?: string
  dniCliente?: string | number
  tipoComprobante?: string
  total?: number | string
}

export async function procesarPago(pedidoId: number, input: ProcesarPagoInput) {
  if (!Number.isInteger(pedidoId)) {
    throw new PaymentError("ID de pedido inválido")
  }

  const { nombreCliente, dniCliente, tipoComprobante, total } = input

  if (!nombreCliente || !dniCliente) {
    throw new PaymentError("Nombre y DNI del cliente son requeridos")
  }

  if (!/^\d{8}$/.test(String(dniCliente))) {
    throw new PaymentError("El DNI debe tener 8 dígitos")
  }

  if (!tipoComprobante || !["boleta", "nota_venta"].includes(tipoComprobante)) {
    throw new PaymentError("Tipo de comprobante inválido")
  }

  const pedido = await pedidosRepository.findByIdWithDetalles(pedidoId)

  if (!pedido) {
    throw new PaymentError("Pedido no encontrado", 404)
  }

  const estadoActual = pedido.estado_pedido?.toUpperCase()

  if (estadoActual === ESTADO_PAGADO) {
    throw new PaymentConflictError("El pedido ya está pagado")
  }

  if (estadoActual !== ESTADO_SERVIDO) {
    throw new PaymentError("Solo se pueden procesar pagos de pedidos servidos")
  }

  // El monto se calcula siempre con los subtotales guardados, nunca con el cliente.
  const totalReal = computeTotal(
    pedido.detallepedido.map((detalle) => Number(detalle.subtotal))
  )

  if (totalReal <= 0) {
    throw new PaymentError("El pedido no tiene un total válido")
  }

  if (total !== undefined && Math.abs(Number(total) - totalReal) > 0.01) {
    throw new PaymentError("El total del pago no coincide con el pedido")
  }

  await prisma.$transaction(async (tx) => {
    const actualizados = await pedidosRepository.markPaidIfServed(tx, pedidoId)

    if (actualizados.count === 0) {
      throw new PaymentConflictError()
    }

    if (pedido.id_mesa > 0) {
      await mesasRepository.setEstado(pedido.id_mesa, ESTADO_MESA_LIBRE, tx)
    }

    await ingresosRepository.create(tx, {
      fecha_ingreso: new Date(),
      monto: totalReal,
      descripcion: `Venta - Pedido #${pedidoId} - ${
        tipoComprobante === "boleta" ? "Boleta" : "Nota de Venta"
      } - Cliente: ${nombreCliente}`,
      categoria: "Ventas",
      cliente: nombreCliente,
      metodo_pago: "Efectivo",
      comprobante: tipoComprobante === "boleta" ? `B-${dniCliente}` : `NV-${dniCliente}`,
      estado: "Registrado",
    })
  })

  return {
    success: true,
    message: "Pago procesado exitosamente",
    pedido: {
      id: pedidoId.toString(),
      estado: ESTADO_PAGADO,
      cliente: { nombre: nombreCliente, dni: dniCliente },
      total: totalReal,
    },
  }
}
