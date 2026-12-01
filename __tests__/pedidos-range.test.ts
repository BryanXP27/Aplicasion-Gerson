import { GET } from '../app/api/pedidos/route';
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

describe('Consulta de pedidos por rango (app/api/pedidos)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
  });

  it('filtra el rango en el servidor usando días de Lima', async () => {
    prismaMock.pedidos.findMany.mockResolvedValue([] as any);

    const req = new NextRequest(
      'http://localhost/api/pedidos?desde=2026-01-05&hasta=2026-01-10'
    );
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.fecha).toBe('2026-01-05');

    // 05:00Z equivale a medianoche en Lima (UTC-5)
    const rangoEsperado = {
      gte: new Date('2026-01-05T05:00:00.000Z'),
      lt: new Date('2026-01-11T05:00:00.000Z'),
    };

    expect(prismaMock.pedidos.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          fecha_pedido: rangoEsperado,
        }),
      })
    );
  });
});
