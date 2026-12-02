import { gastosRepository } from "@/lib/repositories/gastos.repository"
import { ingresosRepository } from "@/lib/repositories/ingresos.repository"
import { presupuestosRepository } from "@/lib/repositories/presupuestos.repository"

export type CrearIngresoInput = {
  monto?: number | string
  descripcion?: string
  categoria?: string
  cliente?: string
  metodo_pago?: string
  comprobante?: string
}

export type CrearGastoInput = {
  monto?: number | string
  descripcion?: string
  categoria?: string
  proveedor?: string
  metodo_pago?: string
  comprobante?: string
}

export type CrearPresupuestoInput = {
  nombre?: string
  monto_total?: number | string
  categoria?: string
  fecha_inicio?: string
  fecha_fin?: string
}

export async function listIngresos() {
  const ingresos = await ingresosRepository.list()

  return ingresos.map((ingreso) => ({
    ...ingreso,
    monto: Number(ingreso.monto),
  }))
}

export async function createIngreso(input: CrearIngresoInput) {
  return ingresosRepository.createRecord({
    fecha_ingreso: new Date(),
    monto: input.monto!,
    descripcion: input.descripcion!,
    categoria: input.categoria!,
    cliente: input.cliente,
    metodo_pago: input.metodo_pago!,
    comprobante: input.comprobante,
    estado: "Registrado",
  })
}

export async function deleteIngreso(id: number) {
  await ingresosRepository.deleteById(id)
}

export async function listGastos() {
  const gastos = await gastosRepository.list()

  return gastos.map((gasto) => ({
    ...gasto,
    monto: Number(gasto.monto),
  }))
}

export async function createGasto(input: CrearGastoInput) {
  return gastosRepository.createRecord({
    fecha_gasto: new Date(),
    monto: input.monto!,
    descripcion: input.descripcion!,
    categoria: input.categoria!,
    proveedor: input.proveedor,
    metodo_pago: input.metodo_pago!,
    comprobante: input.comprobante,
    estado: "Registrado",
  })
}

export async function deleteGasto(id: number) {
  await gastosRepository.deleteById(id)
}

export async function listPresupuestos() {
  const presupuestos = await presupuestosRepository.list()

  return presupuestos.map((presupuesto) => ({
    ...presupuesto,
    monto_total: Number(presupuesto.monto_total),
    monto_usado: Number(presupuesto.monto_usado),
  }))
}

export async function createPresupuesto(input: CrearPresupuestoInput) {
  return presupuestosRepository.createRecord({
    nombre: input.nombre!,
    monto_total: input.monto_total!,
    monto_usado: 0,
    categoria: input.categoria!,
    fecha_inicio: new Date(input.fecha_inicio as string),
    fecha_fin: new Date(input.fecha_fin as string),
    estado: "Activo",
  })
}

/**
 * Resumen del mes actual con serie de 6 meses y proyección de caja.
 * La proyección conserva la simulación original.
 */
export async function getResumenFinanciero() {
  const ahora = new Date()
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
  const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0)

  const ingresos = await ingresosRepository.sumBetween(inicioMes, finMes)
  const gastos = await gastosRepository.sumBetween(inicioMes, finMes)

  const ingresosTotales = Number(ingresos._sum?.monto || 0)
  const gastosTotales = Number(gastos._sum?.monto || 0)
  const utilidadNeta = ingresosTotales - gastosTotales

  const ventasPorMes = []

  for (let i = 5; i >= 0; i--) {
    const fecha = new Date()
    fecha.setMonth(fecha.getMonth() - i)
    const inicio = new Date(fecha.getFullYear(), fecha.getMonth(), 1)
    const fin = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0)

    const ingresosDelMes = await ingresosRepository.sumBetween(inicio, fin)
    const gastosDelMes = await gastosRepository.sumBetween(inicio, fin)

    const ingresosNum = Number(ingresosDelMes._sum?.monto || 0)
    const gastosNum = Number(gastosDelMes._sum?.monto || 0)

    ventasPorMes.push({
      mes: fecha.toLocaleDateString("es-ES", { month: "short" }),
      ingresos: Number.isFinite(ingresosNum) ? ingresosNum : 0,
      gastos: Number.isFinite(gastosNum) ? gastosNum : 0,
    })
  }

  const proyeccionCaja = []
  let saldoActual = Number.isFinite(utilidadNeta) ? utilidadNeta : 0

  for (let i = 1; i <= 6; i++) {
    const fecha = new Date()
    fecha.setMonth(fecha.getMonth() + i)
    saldoActual = saldoActual + (Math.random() * 2000 - 500)
    const saldoNum = Number.isFinite(saldoActual) ? saldoActual : 0

    proyeccionCaja.push({
      mes: fecha.toLocaleDateString("es-ES", { month: "short" }),
      saldo: saldoNum,
    })
  }

  const alertas = []

  if (gastosTotales > ingresosTotales * 0.8) {
    alertas.push({
      id: 1,
      tipo: "gasto",
      mensaje: "Los gastos representan más del 80% de los ingresos",
      urgencia: "alta",
    })
  }

  return {
    ingresosTotales: Number.isFinite(ingresosTotales) ? ingresosTotales : 0,
    gastosTotales: Number.isFinite(gastosTotales) ? gastosTotales : 0,
    utilidadNeta: Number.isFinite(utilidadNeta) ? utilidadNeta : 0,
    flujoActual: Number.isFinite(utilidadNeta) ? utilidadNeta : 0,
    ventasPorMes,
    proyeccionCaja,
    alertas,
  }
}
