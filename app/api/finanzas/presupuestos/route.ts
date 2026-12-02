import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  type CrearPresupuestoInput,
  createPresupuesto,
  listPresupuestos,
} from "@/lib/services/finanzas.service"

export async function GET() {
  const auth = await requireAuth(["Admin", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const presupuestos = await listPresupuestos()

    return NextResponse.json(presupuestos)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al obtener presupuestos" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearPresupuestoInput
    const presupuesto = await createPresupuesto(body)

    return NextResponse.json(presupuesto)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al crear presupuesto" }, { status: 500 })
  }
}
