import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  PedidoConsultaError,
  getTicketDelivery,
} from "@/lib/services/pedidos-consulta.service"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["Admin", "Mesero", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params
    const ticket = await getTicketDelivery(parseInt(id))

    return NextResponse.json(ticket)
  } catch (error) {
    if (error instanceof PedidoConsultaError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error generando ticket:", error)
    return NextResponse.json({ error: "Error al generar ticket" }, { status: 500 })
  }
}
