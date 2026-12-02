import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import { deleteIngreso } from "@/lib/services/finanzas.service"

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["Admin"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { id } = await params

    await deleteIngreso(parseInt(id))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al eliminar ingreso" }, { status: 500 })
  }
}
