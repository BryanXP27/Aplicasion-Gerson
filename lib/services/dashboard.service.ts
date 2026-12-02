import { incrementCounter, setGauge } from "@/lib/metrics"
import { dashboardRepository } from "@/lib/repositories/dashboard.repository"

function getTodayRangeInLima() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })

  const today = formatter.format(new Date())
  const start = new Date(`${today}T05:00:00.000Z`)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)

  return { start, end, today }
}

export async function getDashboard() {
  const { start, end, today } = getTodayRangeInLima()
  const sevenDaysFromNow = new Date(start)
  sevenDaysFromNow.setUTCDate(sevenDaysFromNow.getUTCDate() + 7)

  const results = await Promise.allSettled([
    dashboardRepository.ventasDelDia(start, end),
    dashboardRepository.pedidosActivosDelDia(start, end),
    dashboardRepository.insumosPorVencer(start, sevenDaysFromNow),
    dashboardRepository.insumosStock(),
    dashboardRepository.pedidosPorEstado(start, end),
    dashboardRepository.mesasOcupadas(),
    dashboardRepository.mesasLibres(),
    dashboardRepository.ingresosDelDia(start, end),
  ])

  const ventasResult =
    results[0].status === "fulfilled" ? results[0].value : { _sum: { monto: 0 } }
  const pedidosActivosResult = results[1].status === "fulfilled" ? results[1].value : 0
  const insumosVencerResult = results[2].status === "fulfilled" ? results[2].value : 0
  const insumosResult = results[3].status === "fulfilled" ? results[3].value : []
  const pedidosPorEstado = results[4].status === "fulfilled" ? results[4].value : []
  const mesasOcupadas = results[5].status === "fulfilled" ? results[5].value : 0
  const mesasLibres = results[6].status === "fulfilled" ? results[6].value : 0
  const ingresosHoy =
    results[7].status === "fulfilled" ? results[7].value : { _sum: { total: 0 } }

  const insumosBajoStock = (insumosResult as any[]).filter((insumo) => {
    const stockActual = Number(insumo.stock_act_insu ?? 0)
    const stockMinimo = Number(insumo.stock_min_insu ?? 0)
    return stockActual <= stockMinimo
  }).length

  // Métricas de negocio para monitoreo
  const ventasHoy = Number(ventasResult._sum?.monto ?? 0)
  setGauge("ingresos_totales", ventasHoy, { periodo: "hoy" })
  setGauge("mesas_ocupadas", mesasOcupadas)
  setGauge("mesas_libres", mesasLibres)
  setGauge("pedidos_activos", pedidosActivosResult)
  setGauge("insumos_bajo_stock", insumosBajoStock)
  setGauge("insumos_por_vencer", insumosVencerResult)

  const totalIngresos = Number((ingresosHoy as any)._sum?.total ?? 0)
  incrementCounter("ingresos_monetarios", { periodo: "hoy" }, Math.round(totalIngresos * 100))

  for (const grupo of pedidosPorEstado as Array<{
    estado_pedido: string
    _count: { id_pedido: number }
  }>) {
    setGauge("pedidos_por_estado", grupo._count.id_pedido, { estado: grupo.estado_pedido })
  }

  return {
    ventasHoy,
    pedidosActivos: pedidosActivosResult,
    insumosVencer: insumosVencerResult,
    insumosBajoStock,
    fecha: today,
  }
}
