import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  InventarioError,
  ajustarPresa,
  descontarPresa,
} from "@/lib/services/inventario.service"

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Cocinero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { tipo_presa, cantidad } = await request.json()
    const resultado = await descontarPresa(tipo_presa, cantidad)

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof InventarioError) {
      return NextResponse.json(error.payload, { status: error.status })
    }

    console.error("[DESCONTAR PRESA] Error:", error)
    return NextResponse.json({ error: "Error al descontar presa" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { tipo_presa, cantidad } = await request.json()
    const resultado = await ajustarPresa(tipo_presa, cantidad)

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof InventarioError) {
      return NextResponse.json(error.payload, { status: error.status })
    }

    console.error("[AJUSTAR PRESA] Error:", error)
    return NextResponse.json({ error: "Error al ajustar presa" }, { status: 500 })
  }
}
