import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  InsumoError,
  type CrearInsumoInput,
  createInsumo,
  listInsumos,
} from "@/lib/services/insumos.service"

export async function GET() {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const insumos = await listInsumos()

    return NextResponse.json(insumos)
  } catch (error) {
    console.error("Error obteniendo insumos:", error)
    return NextResponse.json({ error: "Error al obtener insumos" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearInsumoInput
    const insumo = await createInsumo(body)

    return NextResponse.json(insumo)
  } catch (error) {
    if (error instanceof InsumoError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error creando insumo:", error)
    return NextResponse.json({ error: "Error al crear insumo" }, { status: 500 })
  }
}
