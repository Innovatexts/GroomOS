import { PERMISOS, ROLES, type Permiso } from '@barberia/shared';
import { expect, test } from 'vitest';
import type { Acceso } from '../src/modules/auth/guardia.ts';
import { iniciar, sembrarPersona } from './app.ts';
import { admin } from './datos.ts';

// Quién puede usar cada ruta. Una ruta nueva sin fila aquí hace fallar la prueba.
const RUTAS: Record<string, Acceso> = {
  'GET /salud': 'publico',
  'POST /sesion': 'publico',
  'GET /sesion': 'sesion',
  'PUT /sesion/barberia': 'sesion',
  'DELETE /sesion': 'sesion',
  'DELETE /sesiones': 'sesion',
  'POST /contrasena/olvido': 'publico',
  'POST /contrasena/restablecer': 'publico',
  'PATCH /cuenta': 'sesion',
  'PUT /cuenta/contrasena': 'sesion',
  'POST /invitaciones/consultar': 'publico',
  'POST /invitaciones/aceptar': 'publico',
  'GET /barberia': 'barberia.ver',
  'PATCH /barberia': 'barberia.editar',
};
type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const separar = (ruta: string) => ruta.split(' ') as [Metodo, string];

test('cada ruta declara el acceso previsto', async () => {
  const { app } = await iniciar();
  expect(Object.fromEntries(app.rutas.map((r) => [r.ruta, r.acceso]))).toEqual(RUTAS);
});

test('una ruta que no declara su acceso impide arrancar', async () => {
  const { app } = await iniciar();
  expect(() => app.get('/olvidada', () => 'datos')).toThrow(/no declara/);
});

test('sin sesión, las rutas privadas responden 401', async () => {
  const { navegador } = await iniciar();
  for (const [ruta, acceso] of Object.entries(RUTAS)) {
    if (acceso === 'publico') continue;
    expect((await navegador().pedir(...separar(ruta))).statusCode, ruta).toBe(401);
  }
});

test('los cambios que llegan de otro sitio se rechazan, incluso con sesión', async () => {
  const { app, navegador } = await iniciar();
  const persona = navegador();
  await persona.ingresar((await sembrarPersona(['dueno'])).correo);
  for (const ruta of Object.keys(RUTAS)) {
    const [method, url] = separar(ruta);
    if (method === 'GET') continue;
    for (const origin of [undefined, 'null', 'https://otro.co', 'http://localhost:3000.otro.co']) {
      const respuesta = await app.inject({
        method,
        url,
        headers: { cookie: persona.cookie, ...(origin && { origin }) },
      });
      expect(respuesta.statusCode, `${ruta} desde ${origin}`).toBe(403);
    }
  }
  expect((await persona.pedir('GET', '/sesion')).statusCode).toBe(200);
});

test('cada permiso deja pasar solo a los roles de la tabla', async () => {
  const { app, navegador } = await iniciar();
  const permisos = Object.keys(PERMISOS) as Permiso[];
  for (const permiso of permisos) {
    app.get(`/prueba/${permiso}`, { config: { acceso: permiso } }, () => 'pasa');
  }
  for (const rol of ROLES) {
    const persona = navegador();
    await persona.ingresar((await sembrarPersona([rol])).correo);
    for (const permiso of permisos) {
      const esperado = (PERMISOS[permiso] as readonly string[]).includes(rol) ? 200 : 403;
      const respuesta = await persona.pedir('GET', `/prueba/${permiso}`);
      expect(respuesta.statusCode, `${rol} en ${permiso}`).toBe(esperado);
    }
  }
});

test('los roles valen solo en la barbería activa y se pierden al instante', async () => {
  const { app, navegador } = await iniciar();
  app.get('/prueba', { config: { acceso: 'servicios.editar' } }, () => 'pasa');
  const { id, correo, barberias } = await sembrarPersona(['barbero'], ['dueno']);
  const persona = navegador();
  await persona.ingresar(correo);
  const estado = async () => (await persona.pedir('GET', '/prueba')).statusCode;
  const elegir = (barberiaId: string) => persona.pedir('PUT', '/sesion/barberia', { barberiaId });

  expect(await estado()).toBe(409); // tiene dos y aún no elige
  await elegir(barberias[0]!);
  expect(await estado()).toBe(403);
  await elegir(barberias[1]!);
  expect(await estado()).toBe(200);

  const ajena = (await sembrarPersona(['dueno'])).barberias[0]!;
  const inexistente = '00000000-0000-4000-8000-000000000000';
  const respuestas = [await elegir(ajena), await elegir(inexistente)];
  expect(respuestas.map((r) => r.statusCode)).toEqual([404, 404]);
  expect(respuestas[0]!.body).toBe(respuestas[1]!.body);
  expect(await estado()).toBe(200);

  await admin
    .updateTable('roles_usuario')
    .set({ activo: false })
    .where('usuario_id', '=', id)
    .where('rol', '=', 'dueno')
    .execute();
  expect(await estado()).toBe(409);
});

test('una barbería suspendida deja de estar disponible', async () => {
  const { navegador } = await iniciar();
  const { correo, barberias } = await sembrarPersona(['dueno']);
  const persona = navegador();
  await persona.ingresar(correo);
  await admin
    .updateTable('barberias')
    .set({ estado: 'suspendida' })
    .where('id', '=', barberias[0]!)
    .execute();
  const sesion = await persona.pedir('GET', '/sesion');
  expect(sesion.json()).toMatchObject({ barberia: null, roles: [], barberias: [] });
});
