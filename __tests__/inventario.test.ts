import { GET, POST } from '../app/api/inventario-pollos/route';
import { POST as DESCONTAR } from '../app/api/inventario-pollos/descontar/route';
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

const hoy = new Date('2026-12-02T00:00:00.000Z');

function request(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
  });
}

describe('Inventario de pollos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
  });

  it('crea el inventario del día copiando el último registro', async () => {
    prismaMock.inventario_pollos.findUnique.mockResolvedValue(null);
    prismaMock.inventario_pollos.findFirst.mockResolvedValue({
      id_inventario: 1,
      fecha: new Date('2026-12-01T00:00:00.000Z'),
      pollos_totales: 10,
      pechos_disponibles: 20,
      piernas_disponibles: 20,
    } as any);
    prismaMock.inventario_pollos.create.mockResolvedValue({
      id_inventario: 2,
      fecha: hoy,
      pollos_totales: 10,
      pechos_disponibles: 20,
      piernas_disponibles: 20,
    } as any);

    const res = await GET(request('/api/inventario-pollos'));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.pollos_totales).toBe(10);
    expect(prismaMock.inventario_pollos.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        pollos_totales: 10,
        pechos_disponibles: 20,
        piernas_disponibles: 20,
      }),
    });
  });

  it('rechaza una cantidad inválida de pollos', async () => {
    const res = await POST(request('/api/inventario-pollos', 'POST', { pollos_totales: 0 }));
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/número válido/);
  });

  it('calcula 2 pechos y 2 piernas por pollo', async () => {
    prismaMock.inventario_pollos.upsert.mockResolvedValue({
      id_inventario: 2,
      fecha: hoy,
      pollos_totales: 5,
      pechos_disponibles: 10,
      piernas_disponibles: 10,
    } as any);

    const res = await POST(request('/api/inventario-pollos', 'POST', { pollos_totales: 5 }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.pechos_disponibles).toBe(10);
    expect(prismaMock.inventario_pollos.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { pollos_totales: 5, pechos_disponibles: 10, piernas_disponibles: 10 },
      })
    );
  });

  it('no descuenta si no hay stock suficiente', async () => {
    prismaMock.inventario_pollos.findUnique.mockResolvedValue({
      id_inventario: 2,
      fecha: hoy,
      pollos_totales: 5,
      pechos_disponibles: 2,
      piernas_disponibles: 10,
    } as any);

    const res = await DESCONTAR(
      request('/api/inventario-pollos/descontar', 'POST', {
        tipo_presa: 'pecho',
        cantidad: 5,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.disponibles).toBe(2);
    expect(data.faltante).toBe(3);
    expect(prismaMock.inventario_pollos.update).not.toHaveBeenCalled();
  });
});
