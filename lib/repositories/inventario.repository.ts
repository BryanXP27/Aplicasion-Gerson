import { prisma } from "@/lib/prisma"
import type { Db } from "@/lib/repositories/db"

export type InventarioStock = {
  id_inventario: number
  pechos_disponibles: number | null
  piernas_disponibles: number | null
}

export const inventarioRepository = {
  findByFechaDirect(fecha: Date) {
    return prisma.inventario_pollos.findUnique({ where: { fecha } })
  },

  findLatest() {
    return prisma.inventario_pollos.findFirst({
      orderBy: { fecha: "desc" },
    })
  },

  createSnapshot(data: {
    fecha: Date
    pollos_totales: number
    pechos_disponibles: number
    piernas_disponibles: number
  }) {
    return prisma.inventario_pollos.create({ data })
  },

  upsertByFecha(
    fecha: Date,
    data: {
      pollos_totales: number
      pechos_disponibles: number
      piernas_disponibles: number
    }
  ) {
    return prisma.inventario_pollos.upsert({
      where: { fecha },
      update: data,
      create: { fecha, ...data },
    })
  },

  updateByFecha(
    fecha: Date,
    data: { pechos_disponibles?: number; piernas_disponibles?: number }
  ) {
    return prisma.inventario_pollos.update({ where: { fecha }, data })
  },

  /**
   * Bloquea la fila del día para descontar presas sin carreras.
   * Debe usarse dentro de una transacción.
   */
  async findForUpdate(tx: Db, fecha: Date): Promise<InventarioStock[]> {
    return tx.$queryRaw<InventarioStock[]>`
      SELECT "id_inventario", "pechos_disponibles", "piernas_disponibles"
      FROM "inventario_pollos"
      WHERE "fecha" = ${fecha}
      FOR UPDATE
    `
  },

  findByFecha(tx: Db, fecha: Date) {
    return tx.inventario_pollos.findFirst({ where: { fecha } })
  },

  updateDisponibles(
    tx: Db,
    idInventario: number,
    pechos: number,
    piernas: number
  ) {
    return tx.inventario_pollos.update({
      where: { id_inventario: idInventario },
      data: {
        pechos_disponibles: pechos,
        piernas_disponibles: piernas,
      },
    })
  },

  incrementPresa(tx: Db, idInventario: number, tipo: "pecho" | "pierna", cantidad: number) {
    const campo = tipo === "pecho" ? "pechos_disponibles" : "piernas_disponibles"

    return tx.inventario_pollos.update({
      where: { id_inventario: idInventario },
      data: { [campo]: { increment: cantidad } } as any,
    })
  },
}
