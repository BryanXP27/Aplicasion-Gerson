import { prisma } from "@/lib/prisma"
import { type Db, resolveDb } from "@/lib/repositories/db"

export const mesasRepository = {
  listPositive() {
    return prisma.mesas.findMany({
      orderBy: { numero_mesa: "asc" },
    })
  },

  findByNumero(numeroMesa: number) {
    return prisma.mesas.findUnique({ where: { numero_mesa: numeroMesa } })
  },

  findById(id: number) {
    return prisma.mesas.findUnique({ where: { id_mesa: id } })
  },

  create(data: { numero_mesa: number; capacidad_mesa: number; estado_mesa: string }) {
    return prisma.mesas.create({ data })
  },

  update(
    id: number,
    data: { estado_mesa?: string; numero_mesa?: number; capacidad_mesa?: number }
  ) {
    return prisma.mesas.update({ where: { id_mesa: id }, data })
  },

  deleteById(id: number) {
    return prisma.mesas.delete({ where: { id_mesa: id } })
  },

  countActiveOrders(idMesa: number, estadosFinales: string[]) {
    return prisma.pedidos.count({
      where: {
        id_mesa: idMesa,
        estado_pedido: { notIn: estadosFinales },
      },
    })
  },

  countOrdersByMesa(idMesa: number) {
    return prisma.pedidos.count({ where: { id_mesa: idMesa } })
  },

  /**
   * Mesas virtuales para delivery (-1) y para llevar (-2). Se crean la
   * primera vez que se necesita y luego se reutilizan.
   */
  async findOrCreateSpecial(numeroMesa: number) {
    const existente = await prisma.mesas.findFirst({
      where: { numero_mesa: numeroMesa },
    })

    if (existente) return existente

    return prisma.mesas.create({
      data: {
        numero_mesa: numeroMesa,
        capacidad_mesa: 1,
        estado_mesa: "Libre",
      },
    })
  },

  setEstado(idMesa: number, estado: string, tx?: Db) {
    return resolveDb(tx).mesas.update({
      where: { id_mesa: idMesa },
      data: { estado_mesa: estado },
    })
  },
}
