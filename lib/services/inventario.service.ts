import { inventarioRepository } from "@/lib/repositories/inventario.repository"

export class InventarioError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
    readonly extra: Record<string, unknown> = {}
  ) {
    super(message)
    this.name = "InventarioError"
  }

  get payload() {
    return { error: this.message, ...this.extra }
  }
}

function getTodayInLima() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())

  return new Date(`${today}T00:00:00.000Z`)
}

function validarTipoPresa(tipoPresa?: string): "pecho" | "pierna" {
  if (!tipoPresa || (tipoPresa !== "pecho" && tipoPresa !== "pierna")) {
    throw new InventarioError("Tipo de presa inválido. Use 'pecho' o 'pierna'")
  }

  return tipoPresa
}

/** Inventario del día; si no existe, lo crea copiando el último registro. */
export async function getInventarioHoy() {
  const hoy = getTodayInLima()

  const inventario = await inventarioRepository.findByFechaDirect(hoy)

  if (inventario) return inventario

  const ultimoInventario = await inventarioRepository.findLatest()

  return inventarioRepository.createSnapshot({
    fecha: hoy,
    pollos_totales: ultimoInventario?.pollos_totales || 0,
    pechos_disponibles: ultimoInventario?.pechos_disponibles || 0,
    piernas_disponibles: ultimoInventario?.piernas_disponibles || 0,
  })
}

/** Cada pollo aporta 2 pechos y 2 piernas. */
export async function setPollosTotales(pollosTotales: number) {
  if (!pollosTotales || pollosTotales <= 0) {
    throw new InventarioError("Ingrese un número válido de pollos")
  }

  const hoy = getTodayInLima()
  const pechos = pollosTotales * 2
  const piernas = pollosTotales * 2

  return inventarioRepository.upsertByFecha(hoy, {
    pollos_totales: pollosTotales,
    pechos_disponibles: pechos,
    piernas_disponibles: piernas,
  })
}

export async function descontarPresa(tipoPresa: string | undefined, cantidad: number) {
  const tipo = validarTipoPresa(tipoPresa)

  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    throw new InventarioError("Cantidad debe ser un número entero positivo", 400, {
      recibido: cantidad,
    })
  }

  const hoy = getTodayInLima()
  const inventario = await inventarioRepository.findByFechaDirect(hoy)

  if (!inventario) {
    throw new InventarioError(
      "No hay inventario para hoy. Contacta admin para crear registro.",
      400,
      { fecha: hoy.toISOString().split("T")[0] }
    )
  }

  const disponibles =
    tipo === "pecho" ? inventario.pechos_disponibles : inventario.piernas_disponibles

  if (disponibles < cantidad) {
    throw new InventarioError(
      `Stock insuficiente de ${tipo}s. Disponibles: ${disponibles}, Solicitados: ${cantidad}`,
      400,
      {
        disponibles,
        solicitados: cantidad,
        faltante: cantidad - disponibles,
      }
    )
  }

  const data =
    tipo === "pecho"
      ? { pechos_disponibles: disponibles - cantidad }
      : { piernas_disponibles: disponibles - cantidad }

  const actualizado = await inventarioRepository.updateByFecha(hoy, data)

  return {
    success: true,
    tipo_presa: tipo,
    cantidad_descontada: cantidad,
    inventario: {
      pechos: actualizado.pechos_disponibles,
      piernas: actualizado.piernas_disponibles,
      total: actualizado.pollos_totales,
      fecha: actualizado.fecha.toISOString().split("T")[0],
    },
  }
}

export async function ajustarPresa(tipoPresa: string | undefined, cantidad: number) {
  const tipo = validarTipoPresa(tipoPresa)

  if (!Number.isInteger(cantidad) || cantidad < 0) {
    throw new InventarioError(`Cantidad debe ser >= 0. Recibido: ${cantidad}`, 400, {
      sugerencia: "Use POST para descontar, PUT solo para ajustes de inventario.",
    })
  }

  const hoy = getTodayInLima()
  const inventario = await inventarioRepository.findByFechaDirect(hoy)

  if (!inventario) {
    throw new InventarioError(
      "No hay inventario para hoy. Contacta admin para crear registro."
    )
  }

  const valorAnterior =
    tipo === "pecho" ? inventario.pechos_disponibles : inventario.piernas_disponibles

  const data =
    tipo === "pecho"
      ? { pechos_disponibles: cantidad }
      : { piernas_disponibles: cantidad }

  const actualizado = await inventarioRepository.updateByFecha(hoy, data)

  return {
    success: true,
    tipo_presa: tipo,
    ajuste: {
      anterior: valorAnterior,
      nuevo: cantidad,
      diferencia: cantidad - valorAnterior,
    },
    inventario: {
      pechos: actualizado.pechos_disponibles,
      piernas: actualizado.piernas_disponibles,
      total: actualizado.pollos_totales,
      fecha: actualizado.fecha.toISOString().split("T")[0],
    },
  }
}
