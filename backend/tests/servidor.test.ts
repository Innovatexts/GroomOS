import { ROLES } from '@barberia/shared';
import { sql } from 'kysely';
import { expect, test } from 'vitest';
import { leerEntorno } from '../src/config/entorno.ts';
import { crearConexion } from '../src/shared/db.ts';
import { APP_URL, iniciar } from './app.ts';
import { admin } from './datos.ts';

test('/salud responde y envía cabeceras de seguridad', async () => {
  const { app } = await iniciar();
  const respuesta = await app.inject('/salud');
  expect(respuesta.statusCode).toBe(200);
  expect(respuesta.json()).toEqual({ estado: 'ok' });
  expect(respuesta.headers['x-content-type-options']).toBe('nosniff');
});

test('/salud avisa si la base no responde, sin dar detalles', async () => {
  const sinBase = crearConexion('postgres://nadie:clave@127.0.0.1:1/nada');
  const { app } = await iniciar({ db: sinBase });
  const respuesta = await app.inject('/salud');
  expect(respuesta.statusCode).toBe(503);
  expect(respuesta.json()).toEqual({ estado: 'sin_base_de_datos' });
  await sinBase.destroy();
});

test('los errores no dan detalles internos', async () => {
  const { app } = await iniciar();
  app.get('/falla', { config: { acceso: 'publico' } }, () => {
    throw new Error('clave de la base: secreto');
  });
  const falla = await app.inject('/falla');
  expect(falla.statusCode).toBe(500);
  expect(falla.body).not.toContain('secreto');
  const inexistente = await app.inject('/no-existe');
  expect([inexistente.statusCode, inexistente.json()]).toEqual([
    404,
    { mensaje: 'No encontrado.' },
  ]);
  const malFormada = await app.inject({
    method: 'POST',
    url: '/sesion',
    headers: { origin: APP_URL, 'content-type': 'application/json' },
    payload: '{"correo":',
  });
  expect([malFormada.statusCode, malFormada.json()]).toEqual([
    400,
    { mensaje: 'La petición no es válida.' },
  ]);
});

test('el arranque nombra la variable que falta, sin mostrar valores', () => {
  expect(() => leerEntorno({ PORT: '3001' })).toThrow(/DATABASE_URL/);
  expect(() => leerEntorno({ DATABASE_URL: 'secreto' })).toThrow(/^(?!.*secreto)/);
});

test('en producción la dirección pública debe usar https', () => {
  const variables = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://a:b@base/c',
    SMTP_URL: 'smtps://correo',
    CORREO_REMITENTE: 'a@ejemplo.co',
  };
  expect(() => leerEntorno({ ...variables, APP_URL: 'http://ejemplo.co' })).toThrow(/APP_URL/);
  expect(leerEntorno({ ...variables, APP_URL: 'https://ejemplo.co' }).PORT).toBe(3001);
});

test('los roles del código son los mismos de la base', async () => {
  const { rows } = await sql<{ regla: string }>`
    select pg_get_constraintdef(oid) as regla from pg_constraint
     where conrelid = 'roles_usuario'::regclass and contype = 'c'`.execute(admin);
  const enLaBase = [...(rows[0]?.regla ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
  expect(enLaBase.sort()).toEqual([...ROLES].sort());
});
