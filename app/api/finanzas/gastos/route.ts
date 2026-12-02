import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  type CrearGastoInput,
  createGasto,
  listGastos,
} from "@/lib/services/finanzas.service"

export async function GET() {
  const auth = await requireAuth(["Admin", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const gastos = await listGastos()

    return NextResponse.json(gastos)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al obtener gastos" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearGastoInput
    const gasto = await createGasto(body)

    return NextResponse.json(gasto)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al crear gasto" }, { status: 500 })
  }
}
