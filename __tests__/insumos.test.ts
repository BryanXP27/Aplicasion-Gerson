import { GET, POST } from '../app/api/insumos/route';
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

function request(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
  });
}

describe('Insumos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
  });

  it('lista insumos con stock numérico y fecha', async () => {
    prismaMock.insumos.findMany.mockResolvedValue([
      {
        id_insumo: 1,
        nombre_insu: 'Sal',
        stock_act_insu: '2.50',
        stock_min_insu: '1.00',
        unidadmedida_insu: 'kg',
        vencimiento_insu: new Date('2027-01-01T00:00:00Z'),
      },
    ] as any);

    const res = await GET();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data[0]).toEqual({
      id: '1',
      nombre: 'Sal',
      stockActual: 2.5,
      stockMinimo: 1,
      unidadMedida: 'kg',
      fechaVencimiento: '2027-01-01',
    });
  });

  it('rechaza la creación si faltan campos', async () => {
    const res = await POST(request('/api/insumos', 'POST', { nombre: 'Sal' }));
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/Todos los campos/);
    expect(prismaMock.insumos.create).not.toHaveBeenCalled();
  });
});
