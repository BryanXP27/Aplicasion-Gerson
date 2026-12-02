import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

/**
 * La ruta heredada de gastos no envía `id_user`, aunque el esquema lo marca
 * requerido. Se mantiene ese contrato para no alterar el comportamiento.
 */
type GastoCreateData = Omit<Prisma.gastosUncheckedCreateInput, "id_user"> & {
  id_user?: number
}

export const gastosRepository = {
  list() {
    return prisma.gastos.findMany({
      orderBy: { fecha_gasto: "desc" },
    })
  },

  createRecord(data: GastoCreateData) {
    return prisma.gastos.create({
      data: data as Prisma.gastosUncheckedCreateInput,
    })
  },

  deleteById(id: number) {
    return prisma.gastos.delete({ where: { id_gasto: id } })
  },

  sumBetween(start: Date, end: Date) {
    return prisma.gastos.aggregate({
      _sum: { monto: true },
      where: { fecha_gasto: { gte: start, lte: end } },
    })
  },
}
