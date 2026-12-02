import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  UsuarioError,
  type ActualizarUsuarioInput,
  deleteUsuario,
  updateUsuario,
} from "@/lib/services/usuarios.service"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params
    const body = (await request.json()) as ActualizarUsuarioInput
    const usuario = await updateUsuario(parseInt(id), body)

    return NextResponse.json(usuario)
  } catch (error) {
    if (error instanceof UsuarioError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error actualizando usuario:", error)
    return NextResponse.json(
      {
        error: "Error al actualizar usuario",
        details: error instanceof Error ? error.message : "Error desconocido",
      },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params
    const resultado = await deleteUsuario(parseInt(id))

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof UsuarioError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error eliminando usuario:", error)
    return NextResponse.json({ error: "Error al eliminar usuario" }, { status: 500 })
  }
}
