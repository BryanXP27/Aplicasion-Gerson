import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import { getPedidoActivoMesa } from "@/lib/services/pedidos-consulta.service"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ mesaId: string }> }
) {
  const auth = await requireAuth(["Admin", "Mesero", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { mesaId } = await params
    const pedidoActivo = await getPedidoActivoMesa(parseInt(mesaId))

    if (!pedidoActivo) {
      return NextResponse.json(null)
    }

    return NextResponse.json(pedidoActivo)
  } catch (error) {
    console.error("Error verificando mesa activa:", error)
    return NextResponse.json({ error: "Error al verificar mesa" }, { status: 500 })
  }
}
