import {
  type ProductoRaw,
  productosRepository,
} from "@/lib/repositories/productos.repository"

export class ProductoError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = "ProductoError"
  }
}

export type CrearProductoInput = {
  nombre?: string
  descripcion?: string
  precio?: number
  categoria?: string
  estado?: string
  stock?: number
  controlarStock?: boolean
  fechaVencimiento?: string
}

function mapProducto(producto: ProductoRaw) {
  return {
    id: producto.id_produc.toString(),
    nombre: producto.nombre_produc,
    descripcion: producto.descripcion_produc,
    precio: parseFloat(producto.precio_produc.toString()),
    categoria: producto.categoria_produc,
    estado: producto.estado_produc,
    stock: producto.stock_produc || 0,
    controlarStock: producto.controlar_stock ?? true,
    fechaVencimiento: new Date(producto.vencimiento_produc).toISOString().split("T")[0],
  }
}

function validarCampos(input: CrearProductoInput) {
  if (!input.nombre || !input.precio || !input.categoria) {
    throw new ProductoError("Campos requeridos: nombre, precio, categoria")
  }
}

function resolverVencimiento(fechaVencimiento?: string) {
  return fechaVencimiento
    ? new Date(fechaVencimiento)
    : new Date(new Date().getFullYear() + 100, 0, 1)
}

export async function listProductos() {
  const productos = await productosRepository.listRawOrderedByName()

  return productos.map(mapProducto)
}

export async function getProducto(id: number) {
  const filas = await productosRepository.findRawById(id)

  if (!filas || filas.length === 0) {
    throw new ProductoError("Producto no encontrado", 404)
  }

  return mapProducto(filas[0])
}

export async function createProducto(input: CrearProductoInput) {
  validarCampos(input)

  const producto = await productosRepository.create({
    nombre_produc: input.nombre!,
    descripcion_produc: input.descripcion || "",
    precio_produc: input.precio!,
    categoria_produc: input.categoria!,
    estado_produc: input.estado || "Activo",
    vencimiento_produc: resolverVencimiento(input.fechaVencimiento),
  })

  if (input.stock && input.stock > 0) {
    await productosRepository.setStockRaw(producto.id_produc, input.stock)
  }

  if (input.controlarStock !== undefined && input.controlarStock !== true) {
    await productosRepository.setControlarStockRaw(producto.id_produc, input.controlarStock)
  }

  const filasFinales = await productosRepository.findRawById(producto.id_produc)
  const final = filasFinales && filasFinales.length > 0 ? filasFinales[0] : null

  return {
    id: producto.id_produc.toString(),
    nombre: producto.nombre_produc,
    descripcion: producto.descripcion_produc,
    precio: parseFloat(producto.precio_produc.toString()),
    categoria: producto.categoria_produc,
    estado: producto.estado_produc,
    stock: final ? final.stock_produc : 0,
    controlarStock: final ? final.controlar_stock : true,
    fechaVencimiento: producto.vencimiento_produc.toISOString().split("T")[0],
  }
}

export async function updateProducto(id: number, input: CrearProductoInput) {
  validarCampos(input)

  const producto = await productosRepository.update(id, {
    nombre_produc: input.nombre!,
    descripcion_produc: input.descripcion || "",
    precio_produc: input.precio!,
    categoria_produc: input.categoria!,
    estado_produc: input.estado || "Activo",
    vencimiento_produc: resolverVencimiento(input.fechaVencimiento),
  })

  if (input.stock !== undefined) {
    await productosRepository.setStockRaw(id, input.stock)
  }

  if (input.controlarStock !== undefined) {
    await productosRepository.setControlarStockRaw(id, input.controlarStock)
  }

  const filasFinales = await productosRepository.findRawById(id)
  const final = filasFinales && filasFinales.length > 0 ? filasFinales[0] : null

  return {
    id: producto.id_produc.toString(),
    nombre: producto.nombre_produc,
    descripcion: producto.descripcion_produc,
    precio: parseFloat(producto.precio_produc.toString()),
    categoria: producto.categoria_produc,
    estado: producto.estado_produc,
    stock: final ? final.stock_produc : 0,
    controlarStock: final ? final.controlar_stock : true,
    fechaVencimiento: producto.vencimiento_produc?.toISOString().split("T")[0],
  }
}

export async function deleteProducto(id: number) {
  await productosRepository.deleteById(id)

  return { success: true }
}
