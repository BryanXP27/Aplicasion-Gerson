import { EstadoMesa, EstadoPedido } from "@/lib/middleware-auth"
import { mesasRepository } from "@/lib/repositories/mesas.repository"
import { pedidosRepository } from "@/lib/repositories/pedidos.repository"

export class MesaError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "MesaError"
  }
}

type MesaRecord = {
  id_mesa: number
  numero_mesa: number
  capacidad_mesa: number
  estado_mesa: string | null
}

export type CrearMesaInput = {
  numero?: number
  capacidad?: number
}

export type ActualizarMesaInput = {
  estado?: string
  numero?: number
  capacidad?: number
}

function mapMesa(mesa: MesaRecord) {
  return {
    id: mesa.id_mesa.toString(),
    numero: mesa.numero_mesa,
    capacidad: mesa.capacidad_mesa,
    estado: mesa.estado_mesa,
  }
}

export async function listMesas() {
  const mesas = await mesasRepository.listPositive()

  return mesas.filter((mesa) => mesa.numero_mesa > 0).map(mapMesa)
}

export async function createMesa(input: CrearMesaInput) {
  const { numero, capacidad } = input

  if (!numero || !capacidad) {
    throw new MesaError("Número y capacidad son requeridos")
  }

  const existing = await mesasRepository.findByNumero(numero)

  if (existing) {
    throw new MesaError("Ya existe una mesa con ese número")
  }

  const mesa = await mesasRepository.create({
    numero_mesa: numero,
    capacidad_mesa: capacidad,
    estado_mesa: EstadoMesa.LIBRE,
  })

  return mapMesa(mesa)
}

export async function updateMesa(id: number, input: ActualizarMesaInput) {
  const updateData: {
    estado_mesa?: string
    numero_mesa?: number
    capacidad_mesa?: number
  } = {}

  if (input.estado) updateData.estado_mesa = input.estado
  if (input.numero) updateData.numero_mesa = input.numero
  if (input.capacidad) updateData.capacidad_mesa = input.capacidad

  const mesa = await mesasRepository.update(id, updateData)

  return mapMesa(mesa)
}

export async function deleteMesa(id: number) {
  const pedidosActivos = await mesasRepository.countActiveOrders(id, [
    EstadoPedido.PAGADO,
    EstadoPedido.CANCELADO,
  ])

  if (pedidosActivos > 0) {
    throw new MesaError(
      "No se puede eliminar una mesa que tiene pedidos activos. Completar o cancelar los pedidos primero."
    )
  }

  const totalPedidos = await mesasRepository.countOrdersByMesa(id)

  if (totalPedidos > 0) {
    throw new MesaError("No se puede eliminar una mesa que tiene historial de pedidos.")
  }

  await mesasRepository.deleteById(id)

  return { success: true, message: "Mesa eliminada correctamente" }
}

export async function liberarMesa(id: number, pedidoId?: number | string) {
  const mesa = await mesasRepository.findById(id)

  if (!mesa) {
    throw new MesaError("Mesa no encontrada", 404)
  }

  if (pedidoId) {
    const pedido = await pedidosRepository.findById(parseInt(String(pedidoId)))

    if (!pedido) {
      throw new MesaError("Pedido no encontrado", 404)
    }

    if (pedido.estado_pedido?.toUpperCase() !== EstadoPedido.PAGADO) {
      throw new MesaError("Solo se pueden liberar mesas de pedidos pagados")
    }
  }

  const mesaActualizada = await mesasRepository.setEstado(id, EstadoMesa.LIBRE)

  return {
    success: true,
    message: "Mesa liberada exitosamente",
    mesa: {
      id: mesaActualizada.id_mesa.toString(),
      numero: mesaActualizada.numero_mesa,
      estado: mesaActualizada.estado_mesa,
    },
  }
}
