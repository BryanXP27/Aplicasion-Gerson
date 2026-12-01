import {
  IGV_RATE,
  computeSubtotal,
  computeTotal,
  desglosarIGV,
  isValidCustomPrice,
  roundMoney,
} from '../lib/shared/money';

describe('Utilidades monetarias (lib/shared/money.ts)', () => {
  describe('roundMoney', () => {
    it('redondea a dos decimales', () => {
      expect(roundMoney(10.005)).toBe(10.01);
      expect(roundMoney(10.004)).toBe(10);
      expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    });
  });

  describe('computeSubtotal', () => {
    it('multiplica cantidad por precio y redondea', () => {
      expect(computeSubtotal(3, 12.5)).toBe(37.5);
      expect(computeSubtotal(3, 0.1)).toBe(0.3);
    });
  });

  describe('computeTotal', () => {
    it('suma los subtotales sin arrastrar errores de coma flotante', () => {
      expect(computeTotal([0.1, 0.2])).toBe(0.3);
      expect(computeTotal([20, 15])).toBe(35);
    });
  });

  describe('desglosarIGV', () => {
    it('separa el IGV de un total que ya lo incluye', () => {
      expect(desglosarIGV(118)).toEqual({ subtotal: 100, igv: 18, total: 118 });
    });

    it('no agrega IGV adicional: el total se conserva', () => {
      const { total } = desglosarIGV(50);
      expect(total).toBe(50);
      expect(desglosarIGV(50)).toEqual({
        subtotal: 42.37,
        igv: 7.63,
        total: 50,
      });
    });

    it('maneja totales en cero y valores inválidos', () => {
      expect(desglosarIGV(0)).toEqual({ subtotal: 0, igv: 0, total: 0 });
      expect(desglosarIGV(Number.NaN)).toEqual({ subtotal: 0, igv: 0, total: 0 });
    });

    it('usa la tasa de IGV configurada', () => {
      expect(IGV_RATE).toBe(0.18);
    });
  });

  describe('isValidCustomPrice', () => {
    it('acepta precios positivos dentro del máximo', () => {
      expect(isValidCustomPrice(1)).toBe(true);
      expect(isValidCustomPrice('12.50')).toBe(true);
      expect(isValidCustomPrice(9999)).toBe(true);
    });

    it('rechaza cero, negativos, infinitos y textos', () => {
      expect(isValidCustomPrice(0)).toBe(false);
      expect(isValidCustomPrice(-5)).toBe(false);
      expect(isValidCustomPrice(Infinity)).toBe(false);
      expect(isValidCustomPrice('abc')).toBe(false);
      expect(isValidCustomPrice(10000)).toBe(false);
    });
  });
});
