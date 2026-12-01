import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/middleware-auth"
import { computeSubtotal, computeTotal, isValidCustomPrice } from "@/lib/shared/money"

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

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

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

export async function GET(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Mesero", "Cajero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { searchParams } = new URL(request.url)
    const mesaId = searchParams.get("mesaId")
    const estado = searchParams.get("estado")

    // Rango de días solicitado (por defecto, hoy en hora de Lima)
    const { start: hoy, end: mañana, desde } = resolveDayRange(searchParams)

    // Obtener TODOS los pedidos del día para numeración
    const whereParaNumeracion: any = {
      fecha_pedido: {
        gte: hoy,
        lt: mañana,
      },
    }

    // Construir filtros dinámicamente para el resultado
    const whereParaFiltro: any = {
      fecha_pedido: {
        gte: hoy,
        lt: mañana,
      },
    }
    if (mesaId) {
      whereParaFiltro.id_mesa = parseInt(mesaId)
    }
    if (estado) {
      whereParaFiltro.estado_pedido = {
        in: [estado, estado.toUpperCase()],
      }
    }

    // Obtener todos los pedidos del día (para saber la numeración correcta)
    const todosPedidosDelDia = await prisma.pedidos.findMany({
      where: whereParaNumeracion,
      select: { id_pedido: true, fecha_pedido: true },
      orderBy: { fecha_pedido: "desc" },
    })

    // Obtener pedidos con filtros aplicados
    const pedidosRaw = await prisma.pedidos.findMany({
      where: whereParaFiltro,
      include: {
        mesas: true,
        usuarios: {
          select: {
            nombre_user: true,
            apellido_user: true,
          },
        },
        detallepedido: {
          include: {
            productos: true,
          },
        },
      },
      orderBy: { fecha_pedido: "desc" }, // Orden descendente para que los más recientes aparezcan primero
    })

    // Crear un mapa de id_pedido -> número del día basado en TODOS los pedidos del día
    const numeroacionMap = new Map<number, number>()
    todosPedidosDelDia.forEach((pedido, index) => {
      numeroacionMap.set(pedido.id_pedido, todosPedidosDelDia.length - index)
    })

    // Mapear a la estructura esperada por el frontend con numeración por día
    const totalPedidosDelDia = todosPedidosDelDia.length
    const pedidos = pedidosRaw.map((pedido: any) => {
      const numeroDelDia = numeroacionMap.get(pedido.id_pedido) || 0 // Obtener el número asignado
      return {
        id: numeroDelDia.toString(),
        idPedidoDb: pedido.id_pedido.toString(), // Guardar el ID real de la BD por si lo necesitamos
        fecha: pedido.fecha_pedido,
        mesa: {
          id: pedido.mesas.id_mesa.toString(),
          numero: pedido.mesas.numero_mesa,
        },
        mesero: `${pedido.usuarios.nombre_user} ${pedido.usuarios.apellido_user}`,
        estado: pedido.estado_pedido,
        observaciones: pedido.observaciones || null,
        detalles: pedido.detallepedido.map((d: any) => ({
          id: d.id_detalle.toString(),
          producto: {
            id: d.id_produc?.toString() || "otro",
            nombre: d.nombre_produc_personalizado || (d.productos ? d.productos.nombre_produc : "Producto"),
          },
          cantidad: d.cantidad,
          precioUnitario: parseFloat(d.precio_unitario.toString()),
          subtotal: parseFloat(d.subtotal.toString()),
        })),
      }
    })

    // Contar pedidos del día

    return NextResponse.json({
      pedidos,
      totalPedidosDelDia,
      fecha: desde,
    })
  } catch (error) {
    console.error("Error obteniendo pedidos:", error)
    return NextResponse.json({ error: "Error al obtener pedidos" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["Admin", "Mesero"])
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const { mesaId, tipoServicio, detalles, clienteInfo, observaciones, presasPollo } = await request.json()

    if (!detalles || detalles.length === 0) {
      return NextResponse.json({ error: "Detalles del pedido son requeridos" }, { status: 400 })
    }

    // Si es tipo "mesa", validar que tenga mesaId
    if (tipoServicio === "mesa" && !mesaId) {
      return NextResponse.json({ error: "Mesa es requerida para pedidos en el restaurante" }, { status: 400 })
    }

    // ✅ VALIDACIONES ROBUSTAS para delivery y llevar
    if (tipoServicio !== "mesa") {
      if (!clienteInfo) {
        return NextResponse.json(
          { error: "clienteInfo es requerido para delivery/llevar" },
          { status: 400 }
        )
      }

      const { numeroTelefono, nombreCliente, direccion } = clienteInfo

      // Validar teléfono: formato internacional o local peruano
      if (!numeroTelefono || !/^\+?[0-9]{7,15}$/.test(numeroTelefono.replace(/\s/g, ""))) {
        return NextResponse.json(
          { 
            error: "Número de teléfono inválido. Formato: +51 987654321 o 987654321"
          },
          { status: 400 }
        )
      }

      // Validar nombre del cliente
      if (!nombreCliente || nombreCliente.trim().length < 2) {
        return NextResponse.json(
          { error: "Nombre del cliente debe tener al menos 2 caracteres" },
          { status: 400 }
        )
      }

      // Validar dirección para delivery
      if (tipoServicio === "delivery") {
        if (!direccion || direccion.trim().length < 10) {
          return NextResponse.json(
            { error: "Dirección debe tener al menos 10 caracteres (ej: Calle Principal 123, Departamento, Referencia)" },
            { status: 400 }
          )
        }
      }
    }

    let finalMesaId: number | undefined

    if (mesaId) {
      finalMesaId = parseInt(mesaId)
    } else {
      // Para pedidos sin mesa (llevar/delivery), crear o usar mesa especial
      try {
        // Determinar número de mesa según tipo de servicio
        const numeroMesaEspecial = tipoServicio === "delivery" ? -1 : -2 // -1 para Delivery, -2 para Para Llevar
        
        // Buscar o crear mesa especial
        let mesaEspecial: any = await prisma.mesas.findFirst({
          where: { numero_mesa: numeroMesaEspecial },
        })

        if (!mesaEspecial) {
          mesaEspecial = await prisma.mesas.create({
            data: {
              numero_mesa: numeroMesaEspecial,
              capacidad_mesa: 1,
              estado_mesa: "Libre",
            },
          })
        }

        finalMesaId = mesaEspecial.id_mesa
      } catch (error) {
        console.error("Error creando mesa especial:", error)
        return NextResponse.json({ error: "Error al procesar pedido sin mesa" }, { status: 500 })
      }
    }

    const pedido: any = await prisma.pedidos.create({
      data: {
        id_mesa: finalMesaId!,
        id_user: parseInt(auth.session.id),
        estado_pedido: "EN_PREPARACION",
        observaciones: observaciones || null,
      },
    })

    const pechosSolicitados = Number(presasPollo?.pechos || 0)
    const piernasSolicitadas = Number(presasPollo?.piernas || 0)

    if (
      !Number.isInteger(pechosSolicitados) ||
      !Number.isInteger(piernasSolicitadas) ||
      pechosSolicitados < 0 ||
      piernasSolicitadas < 0
    ) {
      await prisma.pedidos.delete({
        where: { id_pedido: pedido.id_pedido },
      }).catch(() => {})

      return NextResponse.json(
        { error: "Las presas de pollo deben ser cantidades enteras no negativas" },
        { status: 400 }
      )
    }

    // ✅ CREAR DETALLES CON TRANSACCIÓN ATÓMICA (evita race conditions)
    try {
      const detallesCreados = await prisma.$transaction(async (tx) => {
        const detalles_creados = []
        const debeDescontarPresas = pechosSolicitados > 0 || piernasSolicitadas > 0

        if (debeDescontarPresas) {
          const hoy = getTodayInLima()
          const inventario = await (tx as any).$queryRaw<Array<any>>`
            SELECT "id_inventario", "pechos_disponibles", "piernas_disponibles"
            FROM "inventario_pollos"
            WHERE "fecha" = ${hoy}
            FOR UPDATE
          `

          if (!inventario || inventario.length === 0) {
            throw new Error("No hay inventario de pollos para hoy. Registra los pollos disponibles antes de crear el pedido.")
          }

          const [stock] = inventario
          const pechosDisponibles = Number(stock.pechos_disponibles || 0)
          const piernasDisponibles = Number(stock.piernas_disponibles || 0)

          if (pechosDisponibles < pechosSolicitados) {
            throw new Error(`Stock insuficiente de pechos. Disponibles: ${pechosDisponibles}, solicitados: ${pechosSolicitados}`)
          }

          if (piernasDisponibles < piernasSolicitadas) {
            throw new Error(`Stock insuficiente de piernas. Disponibles: ${piernasDisponibles}, solicitadas: ${piernasSolicitadas}`)
          }

          await tx.inventario_pollos.update({
            where: { id_inventario: stock.id_inventario },
            data: {
              pechos_disponibles: pechosDisponibles - pechosSolicitados,
              piernas_disponibles: piernasDisponibles - piernasSolicitadas,
            },
          })

          if (pechosSolicitados > 0) {
            await tx.detalle_pollos_pedido.create({
              data: {
                id_pedido: pedido.id_pedido,
                tipo_presa: "pecho",
                cantidad: pechosSolicitados,
              },
            })
          }

          if (piernasSolicitadas > 0) {
            await tx.detalle_pollos_pedido.create({
              data: {
                id_pedido: pedido.id_pedido,
                tipo_presa: "pierna",
                cantidad: piernasSolicitadas,
              },
            })
          }
        }

        for (const d of detalles) {
          const cantidad = Number(d?.cantidad)

          if (!Number.isInteger(cantidad) || cantidad <= 0) {
            throw new Error("Cada detalle debe tener una cantidad entera mayor a cero")
          }

          // Producto personalizado: precio manual validado en el servidor.
          if (typeof d.productoId === "string" && d.productoId.startsWith("otro_")) {
            const nombre = String(d.nombre || "").trim()

            if (nombre.length < 2) {
              throw new Error("Los productos personalizados deben tener un nombre")
            }

            if (!isValidCustomPrice(d.precioUnitario)) {
              throw new Error("El precio del producto personalizado no es válido")
            }

            const precioUnitario = Number(d.precioUnitario)
            const detalle = await tx.detallepedido.create({
              data: {
                id_pedido: pedido.id_pedido,
                nombre_produc_personalizado: nombre,
                cantidad,
                precio_unitario: precioUnitario,
                subtotal: computeSubtotal(cantidad, precioUnitario),
              },
            })
            detalles_creados.push(detalle)
            continue
          }

          const productoId = Number(d.productoId)

          if (!Number.isInteger(productoId)) {
            throw new Error("Producto inválido en el pedido")
          }

          // ✅ 1. LEER CON LOCK (SELECT FOR UPDATE) - Evita race condition
          const producto = await (tx as any).$queryRaw<Array<any>>`
            SELECT "id_produc", "stock_produc", "controlar_stock", "nombre_produc", "precio_produc"
            FROM "productos"
            WHERE "id_produc" = ${productoId}
            FOR UPDATE
          `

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

          // ✅ 2. VALIDAR STOCK ANTES DE DEDUCIR
          if (debeControlarStock && stockActual < cantidad) {
            throw new Error(
              `Stock insuficiente para ${prod.nombre_produc}. Disponible: ${stockActual}, Solicitado: ${cantidad}`
            )
          }

          // ✅ 3. DEDUCIR ATOMICAMENTE (dentro de la transacción)
          if (debeControlarStock) {
            await (tx as any).$executeRaw`
              UPDATE "productos"
              SET "stock_produc" = "stock_produc" - ${cantidad}
              WHERE "id_produc" = ${productoId}
            `
          }

          // ✅ 4. CREAR DETALLE
          const detalle = await tx.detallepedido.create({
            data: {
              id_pedido: pedido.id_pedido,
              id_produc: productoId,
              cantidad,
              precio_unitario: precioUnitario,
              subtotal: computeSubtotal(cantidad, precioUnitario),
            },
          })

          detalles_creados.push(detalle)
        }

        return detalles_creados
      })

      // ✅ 5. ACTUALIZAR TOTAL DEL PEDIDO (usar el campo total en caché)
      const totalReal = computeTotal(
        detallesCreados.map((d) => Number(d.subtotal))
      )

      await prisma.pedidos.update({
        where: { id_pedido: pedido.id_pedido },
        data: { total: totalReal },
      })

      // Crear registro de delivery/para llevar si es necesario
      if (tipoServicio !== "mesa" && clienteInfo) {
        await (prisma as any).pedidos_delivery.create({
          data: {
            id_pedido: pedido.id_pedido,
            numero_telefono: clienteInfo.numeroTelefono,
            nombre_cliente: clienteInfo.nombreCliente,
            direccion: clienteInfo.direccion || null,
            notas: clienteInfo.notas || null,
          },
        })
      }

      // Actualizar estado de la mesa solo si es mesa real
      if (mesaId) {
        await prisma.mesas.update({
          where: { id_mesa: parseInt(mesaId) },
          data: { estado_mesa: "Ocupada" },
        })
      }

      return NextResponse.json({
        id: pedido.id_pedido.toString(),
        fecha: pedido.fecha_pedido,
        mesaId: pedido.id_mesa.toString(),
        tipoServicio: tipoServicio,
        estado: pedido.estado_pedido,
        total: totalReal,
      })
    } catch (error) {
      console.error(`[PEDIDO ${pedido.id_pedido}] Error en transacción:`, error)
      
      // Limpiar el pedido si falló la transacción
      await prisma.pedidos.delete({
        where: { id_pedido: pedido.id_pedido },
      }).catch(() => {})

      const errorMsg = error instanceof Error ? error.message : "Error al crear detalles del pedido"
      return NextResponse.json(
        { error: errorMsg },
        { status: 400 }
      )
    }
  } catch (error) {
    console.error("Error creando pedido:", error)
    return NextResponse.json({ 
      error: "Error al crear pedido",
      details: error instanceof Error ? error.message : "Error desconocido"
    }, { status: 500 })
  }
}
