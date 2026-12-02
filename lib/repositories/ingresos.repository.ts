import type { Prisma } from "@prisma/client"
import type { Db } from "@/lib/repositories/db"

export const ingresosRepository = {
  create(tx: Db, data: Prisma.ingresosUncheckedCreateInput) {
    return tx.ingresos.create({ data })
  },
}
