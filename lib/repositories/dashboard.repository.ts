import { prisma } from "@/lib/prisma"

export const dashboardRepository = {
  ventasDelDia(start: Date, end: Date) {
    return prisma.ingresos.aggregate({
      where: {
        categoria: { in: ["Ventas", "Venta"] },
        estado: "Registrado",
        fecha_ingreso: { gte: start, lt: end },
      },
      _sum: { monto: true },
    })
  },

  pedidosActivosDelDia(start: Date, end: Date) {
    return prisma.pedidos.count({
      where: {
        estado_pedido: {
          in: [
            "EN_PREPARACION",
            "En preparacion",
            "EN_PROCESO",
            "En proceso",
            "LISTO_PARA_RECOGER",
            "Listo para recoger",
            "SERVIDO",
            "Servido",
          ],
        },
        fecha_pedido: { gte: start, lt: end },
      },
    })
  },

  insumosPorVencer(start: Date, end: Date) {
    return prisma.insumos.count({
      where: {
        vencimiento_insu: { gte: start, lt: end },
      },
    })
  },

  insumosStock() {
    return prisma.insumos.findMany({
      select: { stock_act_insu: true, stock_min_insu: true },
    })
  },

  pedidosPorEstado(start: Date, end: Date) {
    return prisma.pedidos.groupBy({
      by: ["estado_pedido"],
      _count: { id_pedido: true },
      where: { fecha_pedido: { gte: start, lt: end } },
    })
  },

  mesasOcupadas() {
    return prisma.mesas.count({
      where: { estado_mesa: "Ocupada", numero_mesa: { gt: 0 } },
    })
  },

  mesasLibres() {
    return prisma.mesas.count({
      where: { estado_mesa: "Libre", numero_mesa: { gt: 0 } },
    })
  },

  ingresosDelDia(start: Date, end: Date) {
    return prisma.pedidos.aggregate({
      _sum: { total: true },
      where: {
        estado_pedido: "PAGADO",
        fecha_pedido: { gte: start, lt: end },
      },
    })
  },
}
