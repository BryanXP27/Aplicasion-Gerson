import { GET as getProductos, POST } from '../app/api/productos/route';
import { GET as getProducto } from '../app/api/productos/[id]/route';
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
const queryRaw = prismaMock.$queryRaw as unknown as jest.Mock;
const executeRaw = prismaMock.$executeRaw as unknown as jest.Mock;

jest.mock('../lib/middleware-auth', () => ({
  requireAuth: jest.fn(),
}));

const params = (id: string) => ({ params: Promise.resolve({ id }) });

const filaProducto = {
  id_produc: 5,
  nombre_produc: 'Pollo',
  descripcion_produc: 'Rico',
  precio_produc: '15.00',
  categoria_produc: 'Pollo',
  estado_produc: 'Activo',
  stock_produc: 10,
  controlar_stock: true,
  vencimiento_produc: new Date('2027-01-01T00:00:00Z'),
};

function request(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
  });
}

describe('Productos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
    executeRaw.mockResolvedValue(1);
  });

  it('lista productos mapeando precio, stock y vencimiento', async () => {
    queryRaw.mockResolvedValue([filaProducto]);

    const res = await getProductos();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data[0]).toEqual({
      id: '5',
      nombre: 'Pollo',
      descripcion: 'Rico',
      precio: 15,
      categoria: 'Pollo',
      estado: 'Activo',
      stock: 10,
      controlarStock: true,
      fechaVencimiento: '2027-01-01',
    });
  });

  it('rechaza la creación si faltan campos requeridos', async () => {
    const res = await POST(request('/api/productos', 'POST', { nombre: 'Pollo' }));
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/Campos requeridos/);
    expect(prismaMock.productos.create).not.toHaveBeenCalled();
  });

  it('crea el producto y devuelve el stock actualizado', async () => {
    prismaMock.productos.create.mockResolvedValue({
      id_produc: 6,
      nombre_produc: 'Pollo',
      descripcion_produc: '',
      precio_produc: '15.00',
      categoria_produc: 'Pollo',
      estado_produc: 'Activo',
      vencimiento_produc: new Date('2027-01-01T00:00:00Z'),
    } as any);
    queryRaw.mockResolvedValue([
      { ...filaProducto, id_produc: 6, stock_produc: 10, controlar_stock: false },
    ]);

    const res = await POST(
      request('/api/productos', 'POST', {
        nombre: 'Pollo',
        precio: 15,
        categoria: 'Pollo',
        stock: 10,
        controlarStock: false,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.id).toBe('6');
    expect(data.stock).toBe(10);
    expect(data.controlarStock).toBe(false);
    expect(executeRaw).toHaveBeenCalledTimes(2);
  });

  it('devuelve 404 si el producto no existe', async () => {
    queryRaw.mockResolvedValue([]);

    const res = await getProducto(request('/api/productos/99'), params('99'));
    const data = await res.json();

    expect(res.status).toBe(404);
    expect(data.error).toMatch(/no encontrado/);
  });
});
