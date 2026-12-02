import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import { listPedidosCocina } from "@/lib/services/pedidos-consulta.service"

export async function GET() {
  const auth = await requireAuth(["Admin", "Cocinero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: 401 })
  }

  try {
    const pedidos = await listPedidosCocina()

    return NextResponse.json(pedidos)
  } catch (error) {
    console.error("Error obteniendo pedidos de cocina:", error)
    return NextResponse.json({ error: "Error al obtener pedidos de cocina" }, { status: 500 })
  }
}
