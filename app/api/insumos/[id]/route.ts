import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  InsumoError,
  type CrearInsumoInput,
  deleteInsumo,
  updateInsumo,
} from "@/lib/services/insumos.service"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params
    const body = (await request.json()) as CrearInsumoInput
    const insumo = await updateInsumo(parseInt(id), body)

    return NextResponse.json(insumo)
  } catch (error) {
    if (error instanceof InsumoError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error actualizando insumo:", error)
    return NextResponse.json({ error: "Error al actualizar insumo" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params
    const resultado = await deleteInsumo(parseInt(id))

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof InsumoError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error eliminando insumo:", error)
    return NextResponse.json({ error: "Error al eliminar insumo" }, { status: 500 })
  }
}
