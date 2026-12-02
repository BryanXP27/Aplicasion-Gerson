import { type NextRequest, NextResponse } from "next/server"
import {
  InventarioError,
  getInventarioHoy,
  setPollosTotales,
} from "@/lib/services/inventario.service"

export async function GET(request: NextRequest) {
  try {
    const inventario = await getInventarioHoy()

    return NextResponse.json(inventario)
  } catch (error) {
    console.error("Error al obtener inventario:", error)
    return NextResponse.json({ error: "Error al obtener inventario" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { pollos_totales } = await request.json()
    const inventario = await setPollosTotales(pollos_totales)

    return NextResponse.json(inventario)
  } catch (error) {
    if (error instanceof InventarioError) {
      return NextResponse.json(error.payload, { status: error.status })
    }

    console.error("Error al actualizar inventario:", error)
    return NextResponse.json({ error: "Error al actualizar inventario" }, { status: 500 })
  }
}
