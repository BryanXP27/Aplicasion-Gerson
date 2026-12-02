import { hashPassword } from "@/lib/auth"
import { usuariosRepository } from "@/lib/repositories/usuarios.repository"

export class UsuarioError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "UsuarioError"
  }
}

export type CrearUsuarioInput = {
  nombre?: string
  apellido?: string
  email?: string
  password?: string
  rol?: string
}

export type ActualizarUsuarioInput = {
  nombre?: string
  email?: string
  password?: string
  rol?: string
}

type UsuarioPublico = {
  id_user: number
  nombre_user: string
  apellido_user: string
  correo_user: string | null
  rol: string
}

function mapUsuario(usuario: UsuarioPublico) {
  return {
    id: usuario.id_user.toString(),
    nombre: `${usuario.nombre_user} ${usuario.apellido_user}`,
    email: usuario.correo_user,
    rol: usuario.rol,
    activo: true,
    createdAt: new Date().toISOString(),
  }
}

export async function listUsuarios() {
  const usuarios = await usuariosRepository.listPublic()

  return usuarios.map(mapUsuario)
}

export async function createUsuario(input: CrearUsuarioInput) {
  const { nombre, apellido, email, password, rol } = input

  if (!nombre || !email || !password || !rol) {
    throw new UsuarioError("Campos requeridos: nombre, email, password, rol")
  }

  const existingUser = await usuariosRepository.findByEmail(email)

  if (existingUser) {
    throw new UsuarioError("El email ya está registrado")
  }

  const hashedPassword = await hashPassword(password)

  const usuario = await usuariosRepository.create({
    nombre_user: nombre,
    apellido_user: apellido || nombre,
    correo_user: email,
    contrasena: hashedPassword,
    rol,
  })

  return {
    id: usuario.id_user.toString(),
    nombre: `${usuario.nombre_user} ${usuario.apellido_user}`,
    email: usuario.correo_user,
    rol: usuario.rol,
    activo: true,
    createdAt: new Date().toISOString(),
  }
}

export async function updateUsuario(id: number, input: ActualizarUsuarioInput) {
  const { nombre, email, password, rol } = input

  console.log("PUT /api/usuarios/[id] - Datos recibidos:", { id, nombre, email, rol })

  if (!nombre || !email || !rol) {
    throw new UsuarioError("Campos requeridos: nombre, email, rol")
  }

  const existingUser = await usuariosRepository.findByEmail(email)

  if (existingUser && existingUser.id_user !== id) {
    throw new UsuarioError("El email ya está registrado")
  }

  const updateData: {
    correo_user: string
    rol: string
    nombre_user?: string
    apellido_user?: string
    contrasena?: string
  } = {
    correo_user: email,
    rol,
  }

  const nameParts = nombre.trim().split(" ")

  if (nameParts.length >= 2) {
    updateData.nombre_user = nameParts[0]
    updateData.apellido_user = nameParts.slice(1).join(" ")
  } else {
    updateData.nombre_user = nombre.trim()
    updateData.apellido_user = nombre.trim()
  }

  if (password && password.trim()) {
    updateData.contrasena = await hashPassword(password)
  }

  console.log("PUT /api/usuarios/[id] - Datos a actualizar:", updateData)

  const usuario = await usuariosRepository.update(id, updateData)

  console.log("PUT /api/usuarios/[id] - Usuario actualizado exitosamente")

  return {
    id: usuario.id_user.toString(),
    nombre: `${usuario.nombre_user} ${usuario.apellido_user}`,
    email: usuario.correo_user,
    rol: usuario.rol,
    activo: true,
  }
}

export async function deleteUsuario(id: number) {
  await usuariosRepository.deleteById(id)

  return { success: true }
}
