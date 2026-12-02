import { insumosRepository } from "@/lib/repositories/insumos.repository"

export class InsumoError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "InsumoError"
  }
}

type DecimalLike = { toString(): string } | string | number

type InsumoRecord = {
  id_insumo: number
  nombre_insu: string
  stock_act_insu: DecimalLike | null
  stock_min_insu: DecimalLike | null
  unidadmedida_insu: string
  vencimiento_insu: Date
}

export type CrearInsumoInput = {
  nombre?: string
  stockActual?: number | string
  stockMinimo?: number | string
  unidadMedida?: string
  fechaVencimiento?: string
}

function mapInsumo(insumo: InsumoRecord) {
  return {
    id: insumo.id_insumo.toString(),
    nombre: insumo.nombre_insu,
    stockActual: parseFloat(insumo.stock_act_insu?.toString() || "0"),
    stockMinimo: parseFloat(insumo.stock_min_insu?.toString() || "0"),
    unidadMedida: insumo.unidadmedida_insu,
    fechaVencimiento: insumo.vencimiento_insu.toISOString().split("T")[0],
  }
}

export async function listInsumos() {
  const insumos = await insumosRepository.list()

  return insumos.map(mapInsumo)
}

export async function createInsumo(input: CrearInsumoInput) {
  const { nombre, stockActual, stockMinimo, unidadMedida, fechaVencimiento } = input

  if (!nombre || stockActual === undefined || stockMinimo === undefined || !unidadMedida) {
    throw new InsumoError("Todos los campos son requeridos")
  }

  const insumo = await insumosRepository.create({
    nombre_insu: nombre,
    stock_act_insu: stockActual,
    stock_min_insu: stockMinimo,
    unidadmedida_insu: unidadMedida,
    vencimiento_insu: new Date(fechaVencimiento as string),
  })

  return mapInsumo(insumo)
}

export async function updateInsumo(id: number, input: CrearInsumoInput) {
  const { nombre, stockActual, stockMinimo, unidadMedida, fechaVencimiento } = input

  const insumo = await insumosRepository.update(id, {
    nombre_insu: nombre,
    stock_act_insu: stockActual,
    stock_min_insu: stockMinimo,
    unidadmedida_insu: unidadMedida,
    vencimiento_insu: fechaVencimiento ? new Date(fechaVencimiento) : undefined,
  })

  return mapInsumo(insumo)
}

export async function deleteInsumo(id: number) {
  await insumosRepository.deleteById(id)

  return { success: true }
}
