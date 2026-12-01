import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyPassword, createToken } from "@/lib/auth"
import { withMetrics } from "@/lib/with-metrics"
import { incrementCounter } from "@/lib/metrics"
import { rateLimit } from "@/lib/rate-limit"

async function handler(request: NextRequest) {
  try {
    const { email, password } = await request.json()
    const normalizedEmail = String(email || "").trim().toLowerCase()
    const normalizedPassword = String(password || "")

    const forwardedFor = request.headers.get("x-forwarded-for")
    const clientIp = forwardedFor?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown"

    const ipAllowed = rateLimit.check(`login:ip:${clientIp}`, 20, 60_000)
    const credentialsAllowed = rateLimit.check(`login:user:${clientIp}:${normalizedEmail}`, 5, 60_000)

    if (!ipAllowed || !credentialsAllowed) {
      incrementCounter("login_attempts_total", { status: "rate_limited" })
      return NextResponse.json(
        { error: "Demasiados intentos de inicio de sesión. Intenta de nuevo en un minuto." },
        { status: 429, headers: { "Retry-After": "60" } }
      )
    }

    if (!normalizedEmail || !normalizedPassword) {
      incrementCounter("login_attempts_total", { status: "validation_error", email: normalizedEmail })
      return NextResponse.json({ error: "Email y contraseña son requeridos" }, { status: 400 })
    }

    const usuario = await prisma.usuarios.findUnique({
      where: { correo_user: normalizedEmail },
    })

    if (!usuario) {
      incrementCounter("login_attempts_total", { status: "user_not_found", email: normalizedEmail })
      return NextResponse.json({ error: "Credenciales inválidas" }, { status: 401 })
    }

    const isValid = await verifyPassword(normalizedPassword, usuario.contrasena)

    if (!isValid) {
      incrementCounter("login_attempts_total", { status: "wrong_password", email: normalizedEmail })
      return NextResponse.json({ error: "Credenciales inválidas" }, { status: 401 })
    }

    rateLimit.reset(`login:user:${clientIp}:${normalizedEmail}`)
    incrementCounter("login_attempts_total", { status: "success", email: normalizedEmail })

    const token = await createToken({
      id: usuario.id_user.toString(),
      nombre: `${usuario.nombre_user} ${usuario.apellido_user}`,
      email: usuario.correo_user || '',
      rol: usuario.rol,
    })

    const response = NextResponse.json({
      success: true,
      usuario: {
        id: usuario.id_user,
        nombre: `${usuario.nombre_user} ${usuario.apellido_user}`,
        email: usuario.correo_user,
        rol: usuario.rol,
      },
    })

    response.cookies.set("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
      path: "/",
    })

    return response
  } catch (error) {
    console.error("Error en login:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

export const POST = withMetrics(handler, "login")
