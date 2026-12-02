import { GET as getCocina } from '../app/api/pedidos/cocina/route';
import { GET as getMesaActiva } from '../app/api/pedidos/mesa-activa/[mesaId]/route';
import { GET as getTicket } from '../app/api/pedidos/[id]/ticket-delivery/route';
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

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const mesaParams = (mesaId: string) => ({ params: Promise.resolve({ mesaId }) });
const req = () => new NextRequest('http://localhost/api/pedidos');

describe('Consultas de pedidos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
  });

  it('lista los pedidos de cocina con sus detalles', async () => {
    prismaMock.pedidos.findMany.mockResolvedValue([
      {
        id_pedido: 7,
        fecha_pedido: new Date('2026-12-02T10:00:00Z'),
        observaciones: null,
        estado_pedido: 'EN_PREPARACION',
        mesas: { id_mesa: 2, numero_mesa: 2 },
        usuarios: { nombre_user: 'Ana', apellido_user: 'Perez' },
        detallepedido: [
          {
            id_detalle: 1,
            id_produc: 5,
            nombre_produc_personalizado: null,
            cantidad: 2,
            precio_unitario: '10.00',
            subtotal: '20.00',
            productos: { nombre_produc: 'Pollo' },
          },
        ],
      },
    ] as any);

    const res = await getCocina();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data[0]).toMatchObject({
      id: '7',
      mesero: 'Ana Perez',
      estado: 'EN_PREPARACION',
    });
    expect(data[0].detalles[0].producto.nombre).toBe('Pollo');
    expect(data[0].detalles[0].subtotal).toBe(20);
  });

  it('devuelve null si la mesa no tiene pedido activo', async () => {
    prismaMock.pedidos.findFirst.mockResolvedValue(null);

    const res = await getMesaActiva(req(), mesaParams('3'));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toBeNull();
  });

  it('suma el total del pedido activo de la mesa', async () => {
    prismaMock.pedidos.findFirst.mockResolvedValue({
      id_pedido: 8,
      id_mesa: 2,
      id_user: 1,
      estado_pedido: 'EN_PROCESO',
      fecha_pedido: new Date('2026-12-02T10:00:00Z'),
      detallepedido: [{ subtotal: '15.50' }, { subtotal: '4.50' }],
    } as any);

    const res = await getMesaActiva(req(), mesaParams('2'));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.total).toBe(20);
  });

  it('rechaza el ticket de un pedido que no es delivery', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue({
      id_pedido: 9,
      pedido_delivery: null,
      detallepedido: [],
      usuarios: { nombre_user: 'Ana', apellido_user: 'Perez' },
    } as any);

    const res = await getTicket(req(), params('9'));
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/no es de delivery/);
  });

  it('genera el ticket HTML del delivery', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue({
      id_pedido: 9,
      fecha_pedido: new Date('2026-12-02T10:00:00Z'),
      observaciones: null,
      pedido_delivery: {
        nombre_cliente: 'Luis',
        numero_telefono: '987654321',
        direccion: 'Calle 123',
        notas: null,
      },
      detallepedido: [
        {
          cantidad: 1,
          nombre_produc_personalizado: null,
          subtotal: '15.00',
          productos: { nombre_produc: 'Pollo' },
        },
      ],
      mesas: { id_mesa: -1, numero_mesa: -1 },
      usuarios: { nombre_user: 'Ana', apellido_user: 'Perez' },
    } as any);

    const res = await getTicket(req(), params('9'));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.html).toContain('TICKET DELIVERY');
    expect(data.html).toContain('Luis');
    expect(data.html).toContain('15.00');
    expect(data.cliente).toBe('Luis');
  });
});
