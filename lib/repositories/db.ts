import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

/**
 * Cliente válido tanto fuera como dentro de una transacción de Prisma.
 * Los repositorios lo reciben cuando el servicio ya abrió la transacción.
 */
export type Db = Prisma.TransactionClient

export function resolveDb(tx?: Db): Db {
  return tx ?? (prisma as unknown as Db)
}
