import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  type CrearIngresoInput,
  createIngreso,
  listIngresos,
} from "@/lib/services/finanzas.service"

export async function GET() {
  const auth = await requireAuth(["Admin", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const ingresos = await listIngresos()

    return NextResponse.json(ingresos)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al obtener ingresos" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearIngresoInput
    const ingreso = await createIngreso(body)

    return NextResponse.json(ingreso)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al crear ingreso" }, { status: 500 })
  }
}
