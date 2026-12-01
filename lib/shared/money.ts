// Utilidades monetarias isomórficas (servidor y cliente).
// Los precios del catálogo se asumen con IGV incluido (precio de venta al público).

export const IGV_RATE = 0.18
export const MAX_CUSTOM_PRICE = 9999

/** Redondea a dos decimales evitando errores de coma flotante. */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Subtotal de una línea: cantidad por precio unitario, redondeado. */
export function computeSubtotal(cantidad: number, precioUnitario: number): number {
  return roundMoney(cantidad * precioUnitario)
}

/** Suma de subtotales, redondeada. */
export function computeTotal(subtotales: number[]): number {
  return roundMoney(subtotales.reduce((sum, subtotal) => sum + subtotal, 0))
}

/**
 * Desglose de un total que ya incluye IGV.
 * No suma IGV sobre el total: separa la parte que corresponde al impuesto.
 */
export function desglosarIGV(totalConIGV: number): { subtotal: number; igv: number; total: number } {
  const total = roundMoney(Number.isFinite(totalConIGV) ? totalConIGV : 0)
  const subtotal = roundMoney(total / (1 + IGV_RATE))
  const igv = roundMoney(total - subtotal)

  return { subtotal, igv, total }
}

/** Precio manual permitido solo para productos personalizados ("otro"). */
export function isValidCustomPrice(value: unknown): boolean {
  const price = Number(value)

  return Number.isFinite(price) && price > 0 && price <= MAX_CUSTOM_PRICE
}
