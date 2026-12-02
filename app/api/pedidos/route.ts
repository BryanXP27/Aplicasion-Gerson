import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  OrderError,
  createPedido,
  listPedidos,
  type CrearPedidoInput,
} from "@/lib/services/pedidos.service"

export async function GET(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Mesero", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { searchParams } = new URL(request.url)
    const resultado = await listPedidos(searchParams)

    return NextResponse.json(resultado)
  } catch (error) {
    console.error("Error obteniendo pedidos:", error)
    return NextResponse.json({ error: "Error al obtener pedidos" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Mesero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearPedidoInput
    const resultado = await createPedido(body, parseInt(auth.session.id))

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error creando pedido:", error)

    return NextResponse.json(
      {
        error: "Error al crear pedido",
        details: error instanceof Error ? error.message : "Error desconocido",
      },
      { status: 500 }
    )
  }
}
