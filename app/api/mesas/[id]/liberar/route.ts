import { type NextRequest, NextResponse } from "next/server"
import { requireAuth, Rol } from "@/lib/middleware-auth"
import { MesaError, liberarMesa } from "@/lib/services/mesas.service"

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(
    { url: request.url, method: request.method },
    [Rol.ADMIN, Rol.MESERO]
  )
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params

  try {
    const { pedidoId } = await request.json()
    const resultado = await liberarMesa(parseInt(id), pedidoId)

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof MesaError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error liberando mesa:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
