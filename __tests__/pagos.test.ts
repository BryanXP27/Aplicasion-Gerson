import { POST } from '../app/api/pagos/[id]/route';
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
  Rol: { ADMIN: 'ADMIN', CAJERO: 'CAJERO' },
  EstadoPedido: { SERVIDO: 'SERVIDO', PAGADO: 'PAGADO' },
}));

const pedidoServido = {
  id_pedido: 10,
  id_mesa: 3,
  estado_pedido: 'SERVIDO',
  detallepedido: [{ subtotal: 100 }, { subtotal: 50 }],
};

function crearRequest(body: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/pagos/10', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

const pagoValido = {
  nombreCliente: 'Ana Pérez',
  dniCliente: '12345678',
  tipoComprobante: 'boleta',
};

function llamarPago(body: Record<string, unknown>) {
  return POST(crearRequest(body), { params: Promise.resolve({ id: '10' }) });
}

describe('Pago de pedidos (app/api/pagos/[id])', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '2', rol: 'CAJERO' },
    });

    prismaMock.$transaction.mockImplementation(async (callback: any) => callback(prismaMock));
    prismaMock.pedidos.updateMany.mockResolvedValue({ count: 1 } as any);
    prismaMock.mesas.update.mockResolvedValue({} as any);
    prismaMock.ingresos.create.mockResolvedValue({} as any);
  });

  it('cobra el total de la base de datos y registra el ingreso una sola vez', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue(pedidoServido as any);

    const res = await llamarPago(pagoValido);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.pedido.total).toBe(150);

    expect(prismaMock.pedidos.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id_pedido: 10,
          estado_pedido: { in: ['SERVIDO', 'Servido'] },
        }),
        data: { estado_pedido: 'PAGADO' },
      })
    );

    expect(prismaMock.ingresos.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.ingresos.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          monto: 150,
          categoria: 'Ventas',
        }),
      })
    );

    expect(prismaMock.mesas.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_mesa: 3 },
        data: { estado_mesa: 'Libre' },
      })
    );
  });

  it('ignora el total enviado por el cliente si coincide, pero cobra el de la base', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue(pedidoServido as any);

    const res = await llamarPago({ ...pagoValido, total: 150 });
    expect(res.status).toBe(200);

    expect(prismaMock.ingresos.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ monto: 150 }) })
    );
  });

  it('rechaza un total manipulado por el cliente', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue(pedidoServido as any);

    const res = await llamarPago({ ...pagoValido, total: 1 });
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toContain('no coincide');
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('rechaza pedidos que todavía no fueron servidos', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue({
      ...pedidoServido,
      estado_pedido: 'EN_PREPARACION',
    } as any);

    const res = await llamarPago(pagoValido);

    expect(res.status).toBe(400);
    expect(prismaMock.ingresos.create).not.toHaveBeenCalled();
  });

  it('rechaza un pedido ya pagado', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue({
      ...pedidoServido,
      estado_pedido: 'PAGADO',
    } as any);

    const res = await llamarPago(pagoValido);

    expect(res.status).toBe(409);
    expect(prismaMock.ingresos.create).not.toHaveBeenCalled();
  });

  it('evita el doble cobro si otra caja pagó al mismo tiempo', async () => {
    prismaMock.pedidos.findUnique.mockResolvedValue(pedidoServido as any);
    prismaMock.pedidos.updateMany.mockResolvedValue({ count: 0 } as any);

    const res = await llamarPago(pagoValido);
    const data = await res.json();

    expect(res.status).toBe(409);
    expect(data.error).toContain('ya fue pagado');
    expect(prismaMock.ingresos.create).not.toHaveBeenCalled();
    expect(prismaMock.mesas.update).not.toHaveBeenCalled();
  });

  it('valida el DNI antes de tocar la base de datos', async () => {
    const res = await llamarPago({ ...pagoValido, dniCliente: '123' });

    expect(res.status).toBe(400);
    expect(prismaMock.pedidos.findUnique).not.toHaveBeenCalled();
  });
});
