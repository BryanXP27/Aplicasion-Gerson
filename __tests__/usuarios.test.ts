import { GET, POST } from '../app/api/usuarios/route';
import { PUT } from '../app/api/usuarios/[id]/route';
import { NextRequest } from 'next/server';
import { prisma } from '../lib/prisma';
import { PrismaClient } from '@prisma/client';
import { DeepMockProxy } from 'jest-mock-extended';
import * as authMiddleware from '../lib/middleware-auth';
import { hashPassword } from '../lib/auth';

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

jest.mock('../lib/auth', () => ({
  hashPassword: jest.fn(async (password: string) => `hashed:${password}`),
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

describe('Usuarios', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authMiddleware.requireAuth as jest.Mock).mockResolvedValue({
      session: { id: '1', rol: 'Admin' },
    });
    (hashPassword as jest.Mock).mockImplementation(async (password: string) => `hashed:${password}`);
  });

  it('lista usuarios sin exponer la contraseña', async () => {
    prismaMock.usuarios.findMany.mockResolvedValue([
      {
        id_user: 1,
        nombre_user: 'Ana',
        apellido_user: 'Perez',
        correo_user: 'ana@gerson.com',
        rol: 'Admin',
      },
    ] as any);

    const res = await GET();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data[0]).toMatchObject({
      id: '1',
      nombre: 'Ana Perez',
      email: 'ana@gerson.com',
      rol: 'Admin',
      activo: true,
    });
    expect(data[0].contrasena).toBeUndefined();
  });

  it('rechaza un email ya registrado', async () => {
    prismaMock.usuarios.findUnique.mockResolvedValue({ id_user: 1 } as any);

    const res = await POST(
      request('/api/usuarios', 'POST', {
        nombre: 'Ana',
        email: 'ana@gerson.com',
        password: 'secreto',
        rol: 'Admin',
      })
    );
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/ya está registrado/);
    expect(prismaMock.usuarios.create).not.toHaveBeenCalled();
  });

  it('crea el usuario con la contraseña hasheada', async () => {
    prismaMock.usuarios.findUnique.mockResolvedValue(null);
    prismaMock.usuarios.create.mockResolvedValue({
      id_user: 2,
      nombre_user: 'Luis',
      apellido_user: 'Gomez',
      correo_user: 'luis@gerson.com',
      rol: 'Mesero',
    } as any);

    const res = await POST(
      request('/api/usuarios', 'POST', {
        nombre: 'Luis',
        apellido: 'Gomez',
        email: 'luis@gerson.com',
        password: 'secreto',
        rol: 'Mesero',
      })
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.id).toBe('2');
    expect(prismaMock.usuarios.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ contrasena: 'hashed:secreto' }),
    });
  });

  it('separa nombre y apellido al actualizar', async () => {
    prismaMock.usuarios.findUnique.mockResolvedValue(null);
    prismaMock.usuarios.update.mockResolvedValue({
      id_user: 2,
      nombre_user: 'Luis',
      apellido_user: 'Gomez Diaz',
      correo_user: 'luis@gerson.com',
      rol: 'Mesero',
    } as any);

    const res = await PUT(
      request('/api/usuarios/2', 'PUT', {
        nombre: 'Luis Gomez Diaz',
        email: 'luis@gerson.com',
        rol: 'Mesero',
      }),
      params('2')
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.nombre).toBe('Luis Gomez Diaz');
    expect(prismaMock.usuarios.update).toHaveBeenCalledWith({
      where: { id_user: 2 },
      data: expect.objectContaining({
        nombre_user: 'Luis',
        apellido_user: 'Gomez Diaz',
      }),
    });
  });
});
