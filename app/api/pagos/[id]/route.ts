import { type NextRequest, NextResponse } from "next/server"
import { requireAuth, Rol } from "@/lib/middleware-auth"
import { PaymentError, procesarPago, type ProcesarPagoInput } from "@/lib/services/pagos.service"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(
    { url: request.url, method: request.method },
    [Rol.ADMIN, Rol.CAJERO]
  )
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { id } = await params

  try {
    const body = (await request.json()) as ProcesarPagoInput
    const resultado = await procesarPago(Number(id), body)

    return NextResponse.json(resultado)
  } catch (error) {
    if (error instanceof PaymentError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error("Error procesando pago:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
