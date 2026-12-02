import { GET as getIngresos } from '../app/api/finanzas/ingresos/route';
import { GET as getResumen } from '../app/api/finanzas/resumen/route';
import { prisma } from '../lib/prisma';
import { PrismaClient } from '@prisma/client';
import { DeepMockProxy } from 'jest-mock-extended';
import * as authMiddleware from '../lib/middleware-auth';

jest.mock('../lib/prisma', () => {
  const { mockDeep } = require('jest-mock-extended');
  return {
    __esModule: true,
    prisma: mockDeep()
  };
});
const prismaMock = prisma as unknown as DeepMockProxy<PrismaClient>;

jest.mock('../lib/middleware-auth', () => ({
  requireAuth: jest.fn(),
}));

describe('Finanzas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
  });

  it('serializa el monto de los ingresos como número', async () => {
    prismaMock.ingresos.findMany.mockResolvedValue([
      { id_ingreso: 1, monto: '12.50' },
    ] as any);

    const res = await getIngresos();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toHaveLength(1);
    expect(data[0].monto).toBe(12.5);
  });

  it('calcula el resumen del mes desde ingresos y gastos', async () => {
    prismaMock.ingresos.aggregate.mockResolvedValue({ _sum: { monto: 100 } } as any);
    prismaMock.gastos.aggregate.mockResolvedValue({ _sum: { monto: 40 } } as any);

    const res = await getResumen();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.ingresosTotales).toBe(100);
    expect(data.gastosTotales).toBe(40);
    expect(data.utilidadNeta).toBe(60);
    expect(data.ventasPorMes).toHaveLength(6);
    expect(data.proyeccionCaja).toHaveLength(6);
  });
});
