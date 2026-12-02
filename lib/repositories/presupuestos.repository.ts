import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

export const presupuestosRepository = {
  list() {
    return prisma.presupuestos.findMany({
      orderBy: { fecha_inicio: "desc" },
    })
  },

  createRecord(data: Prisma.presupuestosUncheckedCreateInput) {
    return prisma.presupuestos.create({ data })
  },
}
