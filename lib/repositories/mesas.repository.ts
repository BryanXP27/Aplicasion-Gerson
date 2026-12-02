import { prisma } from "@/lib/prisma"
import { type Db, resolveDb } from "@/lib/repositories/db"

export const mesasRepository = {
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
