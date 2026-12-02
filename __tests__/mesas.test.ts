import { GET, POST } from '../app/api/mesas/route';
import { DELETE } from '../app/api/mesas/[id]/route';
import { PUT as LIBERAR } from '../app/api/mesas/[id]/liberar/route';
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
  Rol: { ADMIN: 'ADMIN', MESERO: 'MESERO', CAJERO: 'CAJERO', COCINERO: 'COCINERO' },
  EstadoMesa: { LIBRE: 'LIBRE', OCUPADA: 'OCUPADA', RESERVADA: 'RESERVADA' },
  EstadoPedido: {
    EN_PREPARACION: 'EN_PREPARACION',
    EN_PROCESO: 'EN_PROCESO',
    LISTO_PARA_RECOGER: 'LISTO_PARA_RECOGER',
    SERVIDO: 'SERVIDO',
    PAGADO: 'PAGADO',
    CANCELADO: 'CANCELADO',
  },
}));

function request(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
  });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe('Mesas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
  });

  it('lista solo mesas reales y las serializa', async () => {
    prismaMock.mesas.findMany.mockResolvedValue([
      { id_mesa: 1, numero_mesa: 1, capacidad_mesa: 4, estado_mesa: 'Libre' },
      { id_mesa: 2, numero_mesa: -1, capacidad_mesa: 1, estado_mesa: 'Libre' },
    ] as any);

    const res = await GET(request('/api/mesas'));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toHaveLength(1);
    expect(data[0]).toEqual({ id: '1', numero: 1, capacidad: 4, estado: 'Libre' });
  });

  it('rechaza una mesa con número duplicado', async () => {
    prismaMock.mesas.findUnique.mockResolvedValue({ id_mesa: 1 } as any);

    const res = await POST(request('/api/mesas', 'POST', { numero: 1, capacidad: 4 }));
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/Ya existe una mesa/);
    expect(prismaMock.mesas.create).not.toHaveBeenCalled();
  });

  it('no elimina una mesa con pedidos activos', async () => {
    prismaMock.pedidos.count.mockResolvedValue(2 as any);

    const res = await DELETE(request('/api/mesas/5', 'DELETE'), params('5'));
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/pedidos activos/);
    expect(prismaMock.mesas.delete).not.toHaveBeenCalled();
  });

  it('no libera una mesa si el pedido no está pagado', async () => {
    prismaMock.mesas.findUnique.mockResolvedValue({
      id_mesa: 5,
      numero_mesa: 5,
      capacidad_mesa: 4,
      estado_mesa: 'Ocupada',
    } as any);
    prismaMock.pedidos.findUnique.mockResolvedValue({
      id_pedido: 9,
      estado_pedido: 'SERVIDO',
    } as any);

    const res = await LIBERAR(request('/api/mesas/5/liberar', 'PUT', { pedidoId: 9 }), params('5'));
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/pedidos pagados/);
    expect(prismaMock.mesas.update).not.toHaveBeenCalled();
  });
});
