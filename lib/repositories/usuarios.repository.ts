import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

const selectPublico = {
  id_user: true,
  nombre_user: true,
  apellido_user: true,
  correo_user: true,
  rol: true,
} satisfies Prisma.usuariosSelect

export const usuariosRepository = {
  listPublic() {
    return prisma.usuarios.findMany({
      select: selectPublico,
      orderBy: { id_user: "desc" },
    })
  },

  findByEmail(email: string) {
    return prisma.usuarios.findUnique({ where: { correo_user: email } })
  },

  create(data: Prisma.usuariosUncheckedCreateInput) {
    return prisma.usuarios.create({ data })
  },

  update(id: number, data: Prisma.usuariosUncheckedUpdateInput) {
    return prisma.usuarios.update({ where: { id_user: id }, data })
  },

  deleteById(id: number) {
    return prisma.usuarios.delete({ where: { id_user: id } })
  },
}
