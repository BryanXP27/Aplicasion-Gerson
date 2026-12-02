import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import { getResumenFinanciero } from "@/lib/services/finanzas.service"

export async function GET() {
  const auth = await requireAuth(["Admin", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const resumen = await getResumenFinanciero()

    return NextResponse.json(resumen)
  } catch (error) {
    console.error("Error:", error)
    return NextResponse.json({ error: "Error al obtener resumen" }, { status: 500 })
  }
}
