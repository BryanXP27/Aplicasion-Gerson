import { prisma } from "@/lib/prisma"
import { computeSubtotal, computeTotal, isValidCustomPrice } from "@/lib/shared/money"
import { inventarioRepository } from "@/lib/repositories/inventario.repository"
import { mesasRepository } from "@/lib/repositories/mesas.repository"
import { pedidosRepository } from "@/lib/repositories/pedidos.repository"
import { productosRepository } from "@/lib/repositories/productos.repository"

export class OrderError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "OrderError"
  }
}

export class OrderValidationError extends OrderError {
  constructor(message: string) {
    super(message, 400)
  }
}

export class OrderNotFoundError extends OrderError {
  constructor(message = "Pedido no encontrado") {
    super(message, 404)
  }
}

const ESTADOS_CANCELABLES = ["EN_PREPARACION", "EN_PROCESO", "LISTO_PARA_RECOGER", "SERVIDO"]
const ESTADO_CANCELADO = "CANCELADO"
const ESTADO_MESA_LIBRE = "Libre"
const ESTADO_MESA_OCUPADA = "Ocupada"

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

type DetallePedidoInput = {
  productoId: string | number
  cantidad: number
  precioUnitario?: number
  nombre?: string
}

type ClienteInfoInput = {
  numeroTelefono?: string
  nombreCliente?: string
  direccion?: string
  notas?: string
}

export type CrearPedidoInput = {
  mesaId?: string | number
  tipoServicio?: string
  detalles?: DetallePedidoInput[]
  clienteInfo?: ClienteInfoInput
  observaciones?: string
  presasPollo?: { pechos?: number | string; piernas?: number | string }
}

export type ActualizarPedidoInput = {
  estado?: string
  detalles?: DetallePedidoInput[]
  observaciones?: string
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

function getTodayIsoInLima() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
}

/**
 * Rango de días en hora de Lima. Sin parámetros usa solo el día de hoy.
 * `desde` y `hasta` llegan como YYYY-MM-DD.
 */
function resolveDayRange(searchParams: URLSearchParams) {
  let desde = searchParams.get("desde")
  let hasta = searchParams.get("hasta")

  if (!desde || !ISO_DAY.test(desde)) desde = getTodayIsoInLima()
  if (!hasta || !ISO_DAY.test(hasta)) hasta = desde

  if (desde > hasta) {
    ;[desde, hasta] = [hasta, desde]
  }

  const start = new Date(`${desde}T05:00:00.000Z`)
  const end = new Date(`${hasta}T05:00:00.000Z`)
  end.setUTCDate(end.getUTCDate() + 1)

  return { start, end, desde, hasta }
}

function parseMesaId(mesaId: string | number | undefined) {
  return Number.parseInt(String(mesaId), 10)
}

export async function listPedidos(searchParams: URLSearchParams) {
  const mesaId = searchParams.get("mesaId")
  const estado = searchParams.get("estado")
  const { start, end, desde } = resolveDayRange(searchParams)

  const whereBase = {
    fecha_pedido: { gte: start, lt: end },
  }

  const whereFiltro: typeof whereBase & {
    id_mesa?: number
    estado_pedido?: { in: string[] }
  } = { ...whereBase }

  if (mesaId) whereFiltro.id_mesa = Number.parseInt(mesaId, 10)
  if (estado) whereFiltro.estado_pedido = { in: [estado, estado.toUpperCase()] }

  const todosPedidosDelDia = await pedidosRepository.findForDailyNumbering(whereBase)
  const pedidosRaw = await pedidosRepository.findManyWithRelations(whereFiltro)

  const numeracion = new Map<number, number>()
  todosPedidosDelDia.forEach((pedido, index) => {
    numeracion.set(pedido.id_pedido, todosPedidosDelDia.length - index)
  })

  const pedidos = pedidosRaw.map((pedido) => ({
    id: (numeracion.get(pedido.id_pedido) || 0).toString(),
    idPedidoDb: pedido.id_pedido.toString(),
    fecha: pedido.fecha_pedido,
    mesa: {
      id: pedido.mesas.id_mesa.toString(),
      numero: pedido.mesas.numero_mesa,
    },
    mesero: `${pedido.usuarios.nombre_user} ${pedido.usuarios.apellido_user}`,
    estado: pedido.estado_pedido,
    observaciones: pedido.observaciones || null,
    detalles: pedido.detallepedido.map((detalle) => ({
      id: detalle.id_detalle.toString(),
      producto: {
        id: detalle.id_produc?.toString() || "otro",
        nombre:
          detalle.nombre_produc_personalizado ||
          (detalle.productos ? detalle.productos.nombre_produc : "Producto"),
      },
      cantidad: detalle.cantidad,
      precioUnitario: Number.parseFloat(detalle.precio_unitario.toString()),
      subtotal: Number.parseFloat(detalle.subtotal.toString()),
    })),
  }))

  return {
    pedidos,
    totalPedidosDelDia: todosPedidosDelDia.length,
    fecha: desde,
  }
}

export async function getPedido(id: number) {
  const pedido = await pedidosRepository.findByIdWithRelations(id)

  if (!pedido) return null

  let tipoServicio = "mesa"
  if (pedido.mesas.numero_mesa === -1) {
    tipoServicio = pedido.pedido_delivery ? "delivery" : "llevar"
  } else if (pedido.mesas.numero_mesa === -2) {
    tipoServicio = "llevar"
  }

  return {
    id: pedido.id_pedido.toString(),
    fecha: pedido.fecha_pedido,
    mesa: {
      id: pedido.mesas.id_mesa.toString(),
      numero: pedido.mesas.numero_mesa,
    },
    mesero: `${pedido.usuarios?.nombre_user ?? ""} ${pedido.usuarios?.apellido_user ?? ""}`.trim(),
    estado: pedido.estado_pedido,
    estado_pedido: pedido.estado_pedido,
    tipoServicio,
    isDelivery: tipoServicio === "delivery",
    detallepedido: pedido.detallepedido.map((detalle) => ({
      id: detalle.id_detalle.toString(),
      id_produc: detalle.id_produc?.toString() || "otro",
      producto: {
        id: detalle.id_produc?.toString() || "otro",
        nombre:
          detalle.nombre_produc_personalizado ||
          (detalle.productos ? detalle.productos.nombre_produc : "Producto"),
        precio: detalle.productos
          ? Number.parseFloat(detalle.productos.precio_produc.toString())
          : 0,
        categoria: detalle.productos ? detalle.productos.categoria_produc : "Otro",
      },
      cantidad: detalle.cantidad,
      precio_unitario: Number.parseFloat(detalle.precio_unitario.toString()),
      subtotal: Number.parseFloat(detalle.subtotal.toString()),
    })),
    ...(pedido.pedido_delivery && {
      clienteInfo: {
        numero_telefono: pedido.pedido_delivery.numero_telefono,
        nombre_cliente: pedido.pedido_delivery.nombre_cliente,
        direccion: pedido.pedido_delivery.direccion,
        notas: pedido.pedido_delivery.notas,
      },
    }),
  }
}

async function resolverMesa(input: CrearPedidoInput) {
  if (input.mesaId) return parseMesaId(input.mesaId)

  const numeroMesaEspecial = input.tipoServicio === "delivery" ? -1 : -2

  try {
    const mesa = await mesasRepository.findOrCreateSpecial(numeroMesaEspecial)
    return mesa.id_mesa
  } catch (error) {
    console.error("Error creando mesa especial:", error)
    throw new OrderError("Error al procesar pedido sin mesa", 500)
  }
}

function validarCliente(input: CrearPedidoInput) {
  if (input.tipoServicio === "mesa") return

  if (!input.clienteInfo) {
    throw new OrderValidationError("clienteInfo es requerido para delivery/llevar")
  }

  const { numeroTelefono, nombreCliente, direccion } = input.clienteInfo

  if (!numeroTelefono || !/^\+?[0-9]{7,15}$/.test(numeroTelefono.replace(/\s/g, ""))) {
    throw new OrderValidationError(
      "Número de teléfono inválido. Formato: +51 987654321 o 987654321"
    )
  }

  if (!nombreCliente || nombreCliente.trim().length < 2) {
    throw new OrderValidationError("Nombre del cliente debe tener al menos 2 caracteres")
  }

  if (input.tipoServicio === "delivery") {
    if (!direccion || direccion.trim().length < 10) {
      throw new OrderValidationError(
        "Dirección debe tener al menos 10 caracteres (ej: Calle Principal 123, Departamento, Referencia)"
      )
    }
  }
}

export async function createPedido(input: CrearPedidoInput, userId: number) {
  if (!input.detalles || input.detalles.length === 0) {
    throw new OrderValidationError("Detalles del pedido son requeridos")
  }

  if (input.tipoServicio === "mesa" && !input.mesaId) {
    throw new OrderValidationError("Mesa es requerida para pedidos en el restaurante")
  }

  validarCliente(input)

  const finalMesaId = await resolverMesa(input)

  const pedido = await pedidosRepository.createForUser({
    mesaId: finalMesaId,
    userId,
    observaciones: input.observaciones,
  })

  const pechosSolicitados = Number(input.presasPollo?.pechos || 0)
  const piernasSolicitadas = Number(input.presasPollo?.piernas || 0)

  if (
    !Number.isInteger(pechosSolicitados) ||
    !Number.isInteger(piernasSolicitadas) ||
    pechosSolicitados < 0 ||
    piernasSolicitadas < 0
  ) {
    await pedidosRepository.deleteById(pedido.id_pedido).catch(() => {})
    throw new OrderValidationError(
      "Las presas de pollo deben ser cantidades enteras no negativas"
    )
  }

  let detallesCreados

  try {
    detallesCreados = await prisma.$transaction(async (tx) => {
      const detalles: Array<{ id_detalle: number; subtotal: unknown }> = []
      const debeDescontarPresas = pechosSolicitados > 0 || piernasSolicitadas > 0

      if (debeDescontarPresas) {
        const hoy = getTodayInLima()
        const inventario = await inventarioRepository.findForUpdate(tx, hoy)

        if (!inventario || inventario.length === 0) {
          throw new Error(
            "No hay inventario de pollos para hoy. Registra los pollos disponibles antes de crear el pedido."
          )
        }

        const [stock] = inventario
        const pechosDisponibles = Number(stock.pechos_disponibles || 0)
        const piernasDisponibles = Number(stock.piernas_disponibles || 0)

        if (pechosDisponibles < pechosSolicitados) {
          throw new Error(
            `Stock insuficiente de pechos. Disponibles: ${pechosDisponibles}, solicitados: ${pechosSolicitados}`
          )
        }

        if (piernasDisponibles < piernasSolicitadas) {
          throw new Error(
            `Stock insuficiente de piernas. Disponibles: ${piernasDisponibles}, solicitadas: ${piernasSolicitadas}`
          )
        }

        await inventarioRepository.updateDisponibles(
          tx,
          stock.id_inventario,
          pechosDisponibles - pechosSolicitados,
          piernasDisponibles - piernasSolicitadas
        )

        if (pechosSolicitados > 0) {
          await pedidosRepository.createPresa(tx, {
            id_pedido: pedido.id_pedido,
            tipo_presa: "pecho",
            cantidad: pechosSolicitados,
          })
        }

        if (piernasSolicitadas > 0) {
          await pedidosRepository.createPresa(tx, {
            id_pedido: pedido.id_pedido,
            tipo_presa: "pierna",
            cantidad: piernasSolicitadas,
          })
        }
      }

      for (const detalleInput of input.detalles!) {
        const cantidad = Number(detalleInput?.cantidad)

        if (!Number.isInteger(cantidad) || cantidad <= 0) {
          throw new Error("Cada detalle debe tener una cantidad entera mayor a cero")
        }

        // Producto personalizado: precio manual validado en el servidor.
        if (
          typeof detalleInput.productoId === "string" &&
          detalleInput.productoId.startsWith("otro_")
        ) {
          const nombre = String(detalleInput.nombre || "").trim()

          if (nombre.length < 2) {
            throw new Error("Los productos personalizados deben tener un nombre")
          }

          if (!isValidCustomPrice(detalleInput.precioUnitario)) {
            throw new Error("El precio del producto personalizado no es válido")
          }

          const precioUnitario = Number(detalleInput.precioUnitario)
          const detalle = await pedidosRepository.createDetalle(tx, {
            id_pedido: pedido.id_pedido,
            nombre_produc_personalizado: nombre,
            cantidad,
            precio_unitario: precioUnitario,
            subtotal: computeSubtotal(cantidad, precioUnitario),
          })

          detalles.push(detalle)
          continue
        }

        const productoId = Number(detalleInput.productoId)

        if (!Number.isInteger(productoId)) {
          throw new Error("Producto inválido en el pedido")
        }

        const producto = await productosRepository.findForUpdate(tx, productoId)

        if (!producto || producto.length === 0) {
          throw new Error(`Producto ${productoId} no existe`)
        }

        const [prod] = producto
        const debeControlarStock = prod.controlar_stock === true
        const stockActual = Number(prod.stock_produc || 0)
        // El precio de catálogo SIEMPRE sale de la base de datos, nunca del cliente.
        const precioUnitario = Number(prod.precio_produc)

        if (!Number.isFinite(precioUnitario) || precioUnitario < 0) {
          throw new Error(`El producto ${prod.nombre_produc} no tiene un precio válido`)
        }

        if (debeControlarStock && stockActual < cantidad) {
          throw new Error(
            `Stock insuficiente para ${prod.nombre_produc}. Disponible: ${stockActual}, Solicitado: ${cantidad}`
          )
        }

        if (debeControlarStock) {
          await productosRepository.decrementStockRaw(tx, productoId, cantidad)
        }

        const detalle = await pedidosRepository.createDetalle(tx, {
          id_pedido: pedido.id_pedido,
          id_produc: productoId,
          cantidad,
          precio_unitario: precioUnitario,
          subtotal: computeSubtotal(cantidad, precioUnitario),
        })

        detalles.push(detalle)
      }

      return detalles
    })
  } catch (error) {
    console.error(`[PEDIDO ${pedido.id_pedido}] Error en transacción:`, error)

    await pedidosRepository.deleteById(pedido.id_pedido).catch(() => {})

    throw new OrderValidationError(
      error instanceof Error ? error.message : "Error al crear detalles del pedido"
    )
  }

  if (!detallesCreados) {
    throw new OrderError("No se pudieron crear los detalles del pedido", 500)
  }

  const totalReal = computeTotal(detallesCreados.map((detalle) => Number(detalle.subtotal)))

  await pedidosRepository.updateTotal(pedido.id_pedido, totalReal)

  if (input.tipoServicio !== "mesa" && input.clienteInfo) {
    await pedidosRepository.createDelivery({
      id_pedido: pedido.id_pedido,
      numero_telefono: input.clienteInfo.numeroTelefono!,
      nombre_cliente: input.clienteInfo.nombreCliente!,
      direccion: input.clienteInfo.direccion || null,
      notas: input.clienteInfo.notas || null,
    })
  }

  if (input.mesaId) {
    await mesasRepository.setEstado(parseMesaId(input.mesaId), ESTADO_MESA_OCUPADA)
  }

  return {
    id: pedido.id_pedido.toString(),
    fecha: pedido.fecha_pedido,
    mesaId: pedido.id_mesa.toString(),
    tipoServicio: input.tipoServicio,
    estado: pedido.estado_pedido,
    total: totalReal,
  }
}

export async function updatePedido(id: number, body: ActualizarPedidoInput) {
  // CASO 1: solo actualizar estado
  if (body.estado && !body.detalles) {
    const nuevoEstado = body.estado.toUpperCase().replace(/\s+/g, "_")

    const pedido = await pedidosRepository.findByIdWithMesas(id)

    if (!pedido) throw new OrderNotFoundError()

    const pedidoActualizado = await pedidosRepository.updateEstado(id, nuevoEstado)

    if (["COMPLETADO", ESTADO_CANCELADO].includes(nuevoEstado) && pedido.mesas.numero_mesa > 0) {
      await mesasRepository.setEstado(pedido.id_mesa, ESTADO_MESA_LIBRE)
    }

    return {
      id: pedidoActualizado.id_pedido.toString(),
      estado: pedidoActualizado.estado_pedido,
    }
  }

  // CASO 2: actualizar detalles
  if (!body.detalles) {
    throw new OrderValidationError("Faltan detalles o estado en la petición")
  }

  const detallesActualizados = await prisma.$transaction(async (tx) => {
    const detallesAntiguos = await pedidosRepository.listDetalles(tx, id)
    const stockAjustes = new Map<number, number>()

    for (const detalle of detallesAntiguos) {
      if (detalle.id_produc) {
        stockAjustes.set(
          detalle.id_produc,
          (stockAjustes.get(detalle.id_produc) || 0) + detalle.cantidad
        )
      }
    }

    const detallesNormalizados: Array<{
      productoId: number | null
      nombre: string | null
      cantidad: number
      precioUnitario: number
    }> = []

    for (const detalle of body.detalles!) {
      const cantidad = Number(detalle?.cantidad)

      if (!Number.isInteger(cantidad) || cantidad <= 0) {
        throw new OrderValidationError("Cada detalle debe tener una cantidad entera mayor a cero")
      }

      if (String(detalle.productoId).startsWith("otro_")) {
        const nombre = String(detalle.nombre || "").trim()

        if (nombre.length < 2) {
          throw new OrderValidationError("Los productos personalizados deben tener un nombre")
        }

        if (!isValidCustomPrice(detalle.precioUnitario)) {
          throw new OrderValidationError("El precio del producto personalizado no es válido")
        }

        detallesNormalizados.push({
          productoId: null,
          nombre,
          cantidad,
          precioUnitario: Number(detalle.precioUnitario),
        })
        continue
      }

      const productoId = Number(detalle.productoId)

      if (!Number.isInteger(productoId)) {
        throw new OrderValidationError("Producto inválido en el pedido")
      }

      const producto = await productosRepository.findCatalogPrice(tx, productoId)

      if (!producto) {
        throw new OrderValidationError(`Producto ${productoId} no existe`)
      }

      const precioUnitario = Number(producto.precio_produc)

      if (!Number.isFinite(precioUnitario) || precioUnitario < 0) {
        throw new OrderValidationError(
          `El producto ${producto.nombre_produc} no tiene un precio válido`
        )
      }

      stockAjustes.set(productoId, (stockAjustes.get(productoId) || 0) - cantidad)

      detallesNormalizados.push({
        productoId,
        nombre: null,
        cantidad,
        precioUnitario,
      })
    }

    for (const [productoId, ajuste] of stockAjustes.entries()) {
      if (ajuste === 0) continue

      if (ajuste < 0) {
        const producto = await productosRepository.findForStockCheck(tx, productoId)

        if (!producto) {
          throw new OrderValidationError(`Producto ${productoId} no existe`)
        }

        if (producto.controlar_stock && Number(producto.stock_produc) + ajuste < 0) {
          throw new OrderValidationError(
            `Stock insuficiente para ${producto.nombre_produc}. Disponible: ${producto.stock_produc}`
          )
        }
      }

      await productosRepository.adjustStock(tx, productoId, ajuste)
    }

    await pedidosRepository.deleteDetalles(tx, id)

    const creados: Array<{ id_detalle: number; subtotal: unknown }> = []

    for (const detalle of detallesNormalizados) {
      const nuevoDetalle = await pedidosRepository.createDetalle(tx, {
        id_pedido: id,
        id_produc: detalle.productoId,
        nombre_produc_personalizado: detalle.nombre,
        cantidad: detalle.cantidad,
        precio_unitario: detalle.precioUnitario,
        subtotal: computeSubtotal(detalle.cantidad, detalle.precioUnitario),
      })

      creados.push(nuevoDetalle)
    }

    return creados
  })

  const nuevoTotal = computeTotal(detallesActualizados.map((detalle) => Number(detalle.subtotal)))

  const pedidoFinal = await pedidosRepository.updateTotalAndObservaciones(
    id,
    nuevoTotal,
    body.observaciones
  )

  return {
    id: pedidoFinal.id_pedido.toString(),
    estado: pedidoFinal.estado_pedido,
    total: nuevoTotal,
  }
}

export async function cancelPedido(id: number) {
  const pedido = await pedidosRepository.findByIdWithMesas(id)

  if (!pedido) throw new OrderNotFoundError()

  const estadoActual = pedido.estado_pedido?.toUpperCase() ?? ""

  if (!ESTADOS_CANCELABLES.includes(estadoActual) && estadoActual !== "") {
    throw new OrderValidationError(
      `No se puede cancelar un pedido en estado ${pedido.estado_pedido}`
    )
  }

  await prisma.$transaction(async (tx) => {
    // 1. Devolver stock de productos
    const detalles = await pedidosRepository.listDetallesConProducto(tx, id)

    for (const detalle of detalles) {
      await productosRepository.adjustStock(tx, detalle.id_produc!, detalle.cantidad)
    }

    // 2. Devolver presas de pollo
    const detallesPollo = await pedidosRepository.listPresas(tx, id)

    if (detallesPollo.length > 0 && pedido.fecha_pedido) {
      const fecha = new Date(pedido.fecha_pedido)
      fecha.setHours(0, 0, 0, 0)

      const inventario = await inventarioRepository.findByFecha(tx, fecha)

      if (inventario) {
        for (const presa of detallesPollo) {
          await inventarioRepository.incrementPresa(
            tx,
            inventario.id_inventario,
            presa.tipo_presa === "pecho" ? "pecho" : "pierna",
            presa.cantidad
          )
        }
      }
    }

    // 3. Eliminar registros relacionados
    await pedidosRepository.deletePresas(tx, id)
    await pedidosRepository.deleteDetalles(tx, id)
    await pedidosRepository.deleteDelivery(tx, id)

    // 4. Cambiar estado a CANCELADO
    await pedidosRepository.updateEstado(id, ESTADO_CANCELADO, tx)

    // 5. Liberar mesa real
    if (pedido.mesas.numero_mesa > 0) {
      await mesasRepository.setEstado(pedido.id_mesa, ESTADO_MESA_LIBRE, tx)
    }
  })

  return {
    success: true,
    message: "Pedido cancelado y stock devuelto exitosamente",
    id: id.toString(),
  }
}
