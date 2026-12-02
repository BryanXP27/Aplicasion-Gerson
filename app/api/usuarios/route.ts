import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  UsuarioError,
  type CrearUsuarioInput,
  createUsuario,
  listUsuarios,
} from "@/lib/services/usuarios.service"

export async function GET() {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const usuarios = await listUsuarios()

    return NextResponse.json(usuarios)
  } catch (error) {
    console.error("Error obteniendo usuarios:", error)
    return NextResponse.json({ error: "Error al obtener usuarios" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearUsuarioInput
    const usuario = await createUsuario(body)

    return NextResponse.json(usuario)
  } catch (error) {
    if (error instanceof UsuarioError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error creando usuario:", error)
    return NextResponse.json(
      {
        error: "Error al crear usuario",
        details: error instanceof Error ? error.message : "Error desconocido",
      },
      { status: 500 }
    )
  }
}
