import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

export const insumosRepository = {
  list() {
    return prisma.insumos.findMany({
      orderBy: { nombre_insu: "asc" },
    })
  },

  create(data: Prisma.insumosUncheckedCreateInput) {
    return prisma.insumos.create({ data })
  },

  update(id: number, data: Prisma.insumosUncheckedUpdateInput) {
    return prisma.insumos.update({ where: { id_insumo: id }, data })
  },

  deleteById(id: number) {
    return prisma.insumos.delete({ where: { id_insumo: id } })
  },
}
