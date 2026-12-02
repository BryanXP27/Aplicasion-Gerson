import type { Db } from "@/lib/repositories/db"

export type ProductoBloqueado = {
  id_produc: number
  stock_produc: number | null
  controlar_stock: boolean | null
  nombre_produc: string
  precio_produc: number | string
}

export const productosRepository = {
  /**
   * Lee el producto con `SELECT ... FOR UPDATE` para que el stock no cambie
   * entre la validación y el descuento. Debe usarse dentro de una transacción.
   */
  async findForUpdate(tx: Db, id: number): Promise<ProductoBloqueado[]> {
    return tx.$queryRaw<ProductoBloqueado[]>`
      SELECT "id_produc", "stock_produc", "controlar_stock", "nombre_produc", "precio_produc"
      FROM "productos"
      WHERE "id_produc" = ${id}
      FOR UPDATE
    `
  },

  /** Precio de catálogo: la única fuente válida para cobrar un producto. */
  findCatalogPrice(tx: Db, id: number) {
    return tx.productos.findUnique({
      where: { id_produc: id },
      select: { nombre_produc: true, precio_produc: true },
    })
  },

  findForStockCheck(tx: Db, id: number) {
    return tx.productos.findUnique({
      where: { id_produc: id },
      select: { nombre_produc: true, stock_produc: true, controlar_stock: true },
    })
  },

  /** Descuento atómico del stock dentro de la transacción. */
  decrementStockRaw(tx: Db, id: number, cantidad: number) {
    return tx.$executeRaw`
      UPDATE "productos"
      SET "stock_produc" = "stock_produc" - ${cantidad}
      WHERE "id_produc" = ${id}
    `
  },

  /** Ajuste relativo: positivo devuelve stock, negativo lo descuenta. */
  adjustStock(tx: Db, id: number, delta: number) {
    return tx.productos.update({
      where: { id_produc: id },
      data: { stock_produc: { increment: delta } },
    })
  },
}
