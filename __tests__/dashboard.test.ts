import { GET } from '../app/api/dashboard/route';
import { NextRequest } from 'next/server';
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

describe('Dashboard (app/api/dashboard)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });

    prismaMock.ingresos.aggregate.mockResolvedValue({ _sum: { monto: 118 } } as any);
    prismaMock.pedidos.count.mockResolvedValue(3 as any);
    prismaMock.insumos.count.mockResolvedValue(1 as any);
    prismaMock.insumos.findMany.mockResolvedValue([] as any);
    (prismaMock.pedidos.groupBy as any).mockResolvedValue([]);
    prismaMock.mesas.count.mockResolvedValue(2 as any);
    prismaMock.pedidos.aggregate.mockResolvedValue({ _sum: { total: 118 } } as any);
  });

  it('cuenta solo los pedidos activos del día y acepta la categoría histórica Venta', async () => {
    const req = new NextRequest('http://localhost/api/dashboard');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.ventasHoy).toBe(118);
    expect(data.pedidosActivos).toBe(3);

    expect(prismaMock.pedidos.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          fecha_pedido: expect.objectContaining({
            gte: expect.any(Date),
            lt: expect.any(Date),
          }),
        }),
      })
    );

    expect(prismaMock.ingresos.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          categoria: { in: ['Ventas', 'Venta'] },
        }),
      })
    );
  });
});
