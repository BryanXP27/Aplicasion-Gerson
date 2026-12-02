import { type NextRequest, NextResponse } from "next/server"
import { requireAuth, Rol } from "@/lib/middleware-auth"
import {
  MesaError,
  type ActualizarMesaInput,
  deleteMesa,
  updateMesa,
} from "@/lib/services/mesas.service"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(
    { url: request.url, method: request.method },
    [Rol.ADMIN, Rol.MESERO]
  )
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params

  try {
    const body = (await request.json()) as ActualizarMesaInput
    const mesa = await updateMesa(parseInt(id), body)

    return NextResponse.json(mesa)
  } catch (error) {
    if (error instanceof MesaError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error actualizando mesa:", error)
    return NextResponse.json({ error: "Error al actualizar mesa" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(
    { url: request.url, method: request.method },
    [Rol.ADMIN]
  )
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params

  try {
    const resultado = await deleteMesa(parseInt(id))

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof MesaError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error eliminando mesa:", error)
    const errorMessage = error instanceof Error ? error.message : "Error desconocido"
    return NextResponse.json({ error: `Error al eliminar mesa: ${errorMessage}` }, { status: 500 })
  }
}
