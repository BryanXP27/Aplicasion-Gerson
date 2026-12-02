import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/middleware-auth"
import { withMetrics } from "@/lib/with-metrics"
import { getDashboard } from "@/lib/services/dashboard.service"

export const dynamic = "force-dynamic"

async function handler(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const data = await getDashboard()

    return NextResponse.json(data)
  } catch (error) {
    console.error("Error obteniendo dashboard:", error)
    return NextResponse.json({
      ventasHoy: 0,
      pedidosActivos: 0,
      insumosVencer: 0,
      insumosBajoStock: 0,
      fecha: new Date().toISOString().split("T")[0],
    })
  }
}

export const GET = withMetrics(handler, "dashboard")
