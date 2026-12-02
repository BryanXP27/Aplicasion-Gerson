import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import {
  ProductoError,
  type CrearProductoInput,
  createProducto,
  listProductos,
} from "@/lib/services/productos.service"

export async function GET() {
  const auth = await requireAuth(["Admin", "Mesero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const productos = await listProductos()

    return NextResponse.json(productos)
  } catch (error) {
    console.error("Error obteniendo productos:", error)
    return NextResponse.json({ error: "Error al obtener productos" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = (await request.json()) as CrearProductoInput
    const producto = await createProducto(body)

    return NextResponse.json(producto)
  } catch (error) {
    if (error instanceof ProductoError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error creando producto:", error)
    return NextResponse.json(
      {
        error: "Error al crear producto",
        details: error instanceof Error ? error.message : "Error desconocido",
      },
      { status: 500 }
    )
  }
}
