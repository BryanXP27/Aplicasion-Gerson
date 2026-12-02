import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { type Db, resolveDb } from "@/lib/repositories/db"

const includeParaLista = {
  mesas: true,
  usuarios: {
    select: { nombre_user: true, apellido_user: true },
  },
  detallepedido: {
    include: { productos: true },
  },
} satisfies Prisma.pedidosInclude

const includeParaDetalle = {
  mesas: true,
  usuarios: {
    select: { nombre_user: true, apellido_user: true },
  },
  detallepedido: {
    include: { productos: true },
  },
  pedido_delivery: true,
} satisfies Prisma.pedidosInclude

export const pedidosRepository = {
  /**
   * Todos los pedidos del rango, sin relaciones. Se usa para calcular
   * la numeración diaria de los pedidos.
   */
  findForDailyNumbering(where: Prisma.pedidosWhereInput) {
    return prisma.pedidos.findMany({
      where,
      select: { id_pedido: true, fecha_pedido: true },
      orderBy: { fecha_pedido: "desc" },
    })
  },

  findManyWithRelations(where: Prisma.pedidosWhereInput) {
    return prisma.pedidos.findMany({
      where,
      include: includeParaLista,
      orderBy: { fecha_pedido: "desc" },
    })
  },

  /** Pedidos del día que cocina debe ver, del más antiguo al más nuevo. */
  findCocinaDelDia(start: Date, end: Date) {
    return prisma.pedidos.findMany({
      where: {
        fecha_pedido: { gte: start, lt: end },
        estado_pedido: { in: ["EN_PREPARACION", "EN_PROCESO", "LISTO_PARA_RECOGER"] },
      },
      include: includeParaLista,
      orderBy: { fecha_pedido: "asc" },
    })
  },

  /** Pedido abierto de una mesa (sin contar estados finalizados). */
  findActiveByMesa(idMesa: number, estadosFinales: string[]) {
    return prisma.pedidos.findFirst({
      where: {
        id_mesa: idMesa,
        estado_pedido: { notIn: estadosFinales },
      },
      include: {
        detallepedido: { include: { productos: true } },
      },
      orderBy: { fecha_pedido: "desc" },
    })
  },

  /** Pedido con todo lo necesario para imprimir el ticket de delivery. */
  findForTicketDelivery(id: number) {
    return prisma.pedidos.findUnique({
      where: { id_pedido: id },
      include: {
        pedido_delivery: true,
        detallepedido: { include: { productos: true } },
        mesas: true,
        usuarios: {
          select: { nombre_user: true, apellido_user: true },
        },
      },
    })
  },

  findByIdWithRelations(id: number) {
    return prisma.pedidos.findUnique({
      where: { id_pedido: id },
      include: includeParaDetalle,
    })
  },

  findById(id: number) {
    return prisma.pedidos.findUnique({ where: { id_pedido: id } })
  },

  findByIdWithMesas(id: number) {
    return prisma.pedidos.findUnique({
      where: { id_pedido: id },
      include: { mesas: true },
    })
  },

  findByIdWithDetalles(id: number) {
    return prisma.pedidos.findUnique({
      where: { id_pedido: id },
      include: { detallepedido: true },
    })
  },

  /**
   * Marca el pedido como pagado solo si sigue servido. El `where` con estado
   * evita que dos cajas cobren el mismo pedido a la vez.
   */
  markPaidIfServed(tx: Db, id: number) {
    return tx.pedidos.updateMany({
      where: {
        id_pedido: id,
        estado_pedido: { in: ["SERVIDO", "Servido"] },
      },
      data: { estado_pedido: "PAGADO" },
    })
  },

  createForUser(input: { mesaId: number; userId: number; observaciones?: string | null }) {
    return prisma.pedidos.create({
      data: {
        id_mesa: input.mesaId,
        id_user: input.userId,
        estado_pedido: "EN_PREPARACION",
        observaciones: input.observaciones || null,
      },
    })
  },

  deleteById(id: number, tx?: Db) {
    return resolveDb(tx).pedidos.delete({ where: { id_pedido: id } })
  },

  updateTotal(id: number, total: number) {
    return prisma.pedidos.update({
      where: { id_pedido: id },
      data: { total },
    })
  },

  updateTotalAndObservaciones(id: number, total: number, observaciones?: string | null) {
    return prisma.pedidos.update({
      where: { id_pedido: id },
      data: { total, observaciones: observaciones || null },
    })
  },

  updateEstado(id: number, estado: string, tx?: Db) {
    return resolveDb(tx).pedidos.update({
      where: { id_pedido: id },
      data: { estado_pedido: estado },
    })
  },

  listDetalles(tx: Db, idPedido: number) {
    return tx.detallepedido.findMany({ where: { id_pedido: idPedido } })
  },

  listDetallesConProducto(tx: Db, idPedido: number) {
    return tx.detallepedido.findMany({
      where: { id_pedido: idPedido, id_produc: { not: null } },
    })
  },

  createDetalle(tx: Db, data: Prisma.detallepedidoUncheckedCreateInput) {
    return tx.detallepedido.create({ data })
  },

  deleteDetalles(tx: Db, idPedido: number) {
    return tx.detallepedido.deleteMany({ where: { id_pedido: idPedido } })
  },

  listPresas(tx: Db, idPedido: number) {
    return tx.detalle_pollos_pedido.findMany({ where: { id_pedido: idPedido } })
  },

  createPresa(
    tx: Db,
    data: { id_pedido: number; tipo_presa: "pecho" | "pierna"; cantidad: number }
  ) {
    return tx.detalle_pollos_pedido.create({ data })
  },

  deletePresas(tx: Db, idPedido: number) {
    return tx.detalle_pollos_pedido.deleteMany({ where: { id_pedido: idPedido } })
  },

  createDelivery(data: Prisma.pedidos_deliveryUncheckedCreateInput, tx?: Db) {
    return resolveDb(tx).pedidos_delivery.create({ data })
  },

  deleteDelivery(tx: Db, idPedido: number) {
    return tx.pedidos_delivery.deleteMany({ where: { id_pedido: idPedido } })
  },
}
