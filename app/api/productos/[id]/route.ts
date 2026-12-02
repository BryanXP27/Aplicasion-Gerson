import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  ProductoError,
  type CrearProductoInput,
  deleteProducto,
  getProducto,
  updateProducto,
} from "@/lib/services/productos.service"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params
    const producto = await getProducto(parseInt(id))

    return NextResponse.json(producto)
  } catch (error) {
    if (error instanceof ProductoError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error obteniendo producto:", error)
    return NextResponse.json(
      {
        error: "Error al obtener producto",
        details: error instanceof Error ? error.message : "Error desconocido",
      },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params
    const body = (await request.json()) as CrearProductoInput
    const producto = await updateProducto(parseInt(id), body)

    return NextResponse.json(producto)
  } catch (error) {
    if (error instanceof ProductoError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error actualizando producto:", error)
    return NextResponse.json(
      {
        error: "Error al actualizar producto",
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
    const resultado = await deleteProducto(parseInt(id))

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof ProductoError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error eliminando producto:", error)
    return NextResponse.json(
      {
        error: "Error al eliminar producto",
        details: error instanceof Error ? error.message : "Error desconocido",
      },
      { status: 500 }
    )
  }
}
