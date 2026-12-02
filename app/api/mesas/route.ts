import { type NextRequest, NextResponse } from "next/server"
import { requireAuth, Rol } from "@/lib/middleware-auth"
import { withMetrics } from "@/lib/with-metrics"
import { MesaError, type CrearMesaInput, createMesa, listMesas } from "@/lib/services/mesas.service"

async function getHandler(request: NextRequest) {
  const auth = await requireAuth(
    { url: request.url, method: request.method },
    [Rol.ADMIN, Rol.MESERO, Rol.CAJERO, Rol.COCINERO]
  )
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const mesas = await listMesas()

    return NextResponse.json(mesas)
  } catch (error) {
    console.error("Error obteniendo mesas:", error)
    return NextResponse.json({ error: "Error al obtener mesas" }, { status: 500 })
  }
}

export const GET = withMetrics(getHandler, "mesas")

export async function POST(request: NextRequest) {
  const auth = await requireAuth(
    { url: request.url, method: request.method },
    [Rol.ADMIN]
  )
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearMesaInput
    const mesa = await createMesa(body)

    return NextResponse.json(mesa)
  } catch (error) {
    if (error instanceof MesaError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error creando mesa:", error)
    return NextResponse.json({ error: "Error al crear mesa" }, { status: 500 })
  }
}
