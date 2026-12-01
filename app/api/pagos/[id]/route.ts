import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth, Rol, EstadoPedido } from "@/lib/middleware-auth"
import { computeTotal } from "@/lib/shared/money"

class PaymentConflictError extends Error {}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(
    { url: request.url, method: request.method },
    [Rol.ADMIN, Rol.CAJERO]
  )
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params
  try {
    const pedidoId = Number(id)

    if (!Number.isInteger(pedidoId)) {
      return NextResponse.json({ error: "ID de pedido inválido" }, { status: 400 })
    }

    const { nombreCliente, dniCliente, tipoComprobante, total } = await request.json()

    if (!nombreCliente || !dniCliente) {
      return NextResponse.json({ error: "Nombre y DNI del cliente son requeridos" }, { status: 400 })
    }

    if (!/^\d{8}$/.test(String(dniCliente))) {
      return NextResponse.json({ error: "El DNI debe tener 8 dígitos" }, { status: 400 })
    }

    if (!tipoComprobante || !["boleta", "nota_venta"].includes(tipoComprobante)) {
      return NextResponse.json({ error: "Tipo de comprobante inválido" }, { status: 400 })
    }

    const pedidoExistente = await prisma.pedidos.findUnique({
      where: { id_pedido: pedidoId },
      include: { detallepedido: true },
    })

    if (!pedidoExistente) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })
    }

    const estadoActual = pedidoExistente.estado_pedido?.toUpperCase()

    if (estadoActual === EstadoPedido.PAGADO) {
      return NextResponse.json({ error: "El pedido ya está pagado" }, { status: 409 })
    }

    if (estadoActual !== EstadoPedido.SERVIDO) {
      return NextResponse.json(
        { error: "Solo se pueden procesar pagos de pedidos servidos" },
        { status: 400 }
      )
    }

    // El monto se calcula siempre con los subtotales guardados, nunca con el cliente.
    const totalReal = computeTotal(
      pedidoExistente.detallepedido.map((detalle) => Number(detalle.subtotal))
    )

    if (totalReal <= 0) {
      return NextResponse.json({ error: "El pedido no tiene un total válido" }, { status: 400 })
    }

    if (total !== undefined && Math.abs(Number(total) - totalReal) > 0.01) {
      return NextResponse.json({ error: "El total del pago no coincide con el pedido" }, { status: 400 })
    }

    const { pedidoActualizado } = await prisma.$transaction(async (tx) => {
      // La condición de estado evita un doble cobro si dos cajas pagan a la vez.
      const actualizados = await tx.pedidos.updateMany({
        where: {
          id_pedido: pedidoId,
          estado_pedido: { in: [EstadoPedido.SERVIDO, "Servido"] },
        },
        data: { estado_pedido: EstadoPedido.PAGADO },
      })

      if (actualizados.count === 0) {
        throw new PaymentConflictError()
      }

      if (pedidoExistente.id_mesa > 0) {
        await tx.mesas.update({
          where: { id_mesa: pedidoExistente.id_mesa },
          data: { estado_mesa: "Libre" },
        })
      }

      await tx.ingresos.create({
        data: {
          fecha_ingreso: new Date(),
          monto: totalReal,
          descripcion: `Venta - Pedido #${pedidoId} - ${tipoComprobante === "boleta" ? "Boleta" : "Nota de Venta"} - Cliente: ${nombreCliente}`,
          categoria: "Ventas",
          cliente: nombreCliente,
          metodo_pago: "Efectivo",
          comprobante: tipoComprobante === "boleta" ? `B-${dniCliente}` : `NV-${dniCliente}`,
          estado: "Registrado",
        },
      })

      return {
        pedidoActualizado: { id_pedido: pedidoId, estado_pedido: EstadoPedido.PAGADO },
      }
    })

    return NextResponse.json({
      success: true,
      message: "Pago procesado exitosamente",
      pedido: {
        id: pedidoActualizado.id_pedido.toString(),
        estado: pedidoActualizado.estado_pedido,
        cliente: { nombre: nombreCliente, dni: dniCliente },
        total: totalReal,
      },
    })
  } catch (error) {
    if (error instanceof PaymentConflictError) {
      return NextResponse.json(
        { error: "El pedido ya fue pagado o cambió de estado. Actualiza la lista." },
        { status: 409 }
      )
    }

    console.error("Error procesando pago:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
