import { ROLES } from '@barberia/shared';
import { sql } from 'kysely';
import { expect, test } from 'vitest';
import { crearApp } from '../src/app.ts';
import { leerEntorno } from '../src/config/entorno.ts';
import { crearConexion } from '../src/shared/db.ts';
import { admin, db } from './datos.ts';

test('/salud responde y envía cabeceras de seguridad', async () => {
  const app = await crearApp(db);
  const respuesta = await app.inject('/salud');
  expect(respuesta.statusCode).toBe(200);
  expect(respuesta.json()).toEqual({ estado: 'ok' });
  expect(respuesta.headers['x-content-type-options']).toBe('nosniff');
});

test('/salud avisa si la base no responde, sin dar detalles', async () => {
  const sinBase = crearConexion('postgres://nadie:clave@127.0.0.1:1/nada');
  const app = await crearApp(sinBase);
  const respuesta = await app.inject('/salud');
  expect(respuesta.statusCode).toBe(503);
  expect(respuesta.json()).toEqual({ estado: 'sin_base_de_datos' });
  await sinBase.destroy();
});

test('el arranque nombra la variable que falta, sin mostrar valores', () => {
  expect(() => leerEntorno({ PORT: '3001' })).toThrow(/DATABASE_URL/);
  expect(() => leerEntorno({ DATABASE_URL: 'secreto' })).toThrow(/^(?!.*secreto)/);
});

test('los roles del código son los mismos de la base', async () => {
  const { rows } = await sql<{ regla: string }>`
    select pg_get_constraintdef(oid) as regla from pg_constraint
     where conrelid = 'roles_usuario'::regclass and contype = 'c'`.execute(admin);
  const enLaBase = [...(rows[0]?.regla ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
  expect(enLaBase.sort()).toEqual([...ROLES].sort());
});
