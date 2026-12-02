import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { Db } from "@/lib/repositories/db"

export const ingresosRepository = {
  list() {
    return prisma.ingresos.findMany({
      orderBy: { fecha_ingreso: "desc" },
    })
  },

  /** Uso general (finanzas). */
  createRecord(data: Prisma.ingresosUncheckedCreateInput) {
    return prisma.ingresos.create({ data })
  },

  deleteById(id: number) {
    return prisma.ingresos.delete({ where: { id_ingreso: id } })
  },

  sumBetween(start: Date, end: Date) {
    return prisma.ingresos.aggregate({
      _sum: { monto: true },
      where: { fecha_ingreso: { gte: start, lte: end } },
    })
  },

  /** Uso transaccional (cobro de pedidos). */
  create(tx: Db, data: Prisma.ingresosUncheckedCreateInput) {
    return tx.ingresos.create({ data })
  },
}
