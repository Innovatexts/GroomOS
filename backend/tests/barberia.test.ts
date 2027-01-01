import { expect, test } from 'vitest';
import { iniciar, sembrarPersona } from './app.ts';
import { admin } from './datos.ts';

const DATOS = {
  nombre: 'La Décima',
  nit: '900.123.456-7',
  telefono: '604 555 0142',
  correo: 'Hola@LaDecima.co',
  ciudad: 'Medellín',
  direccion: 'Calle 10 # 43-20, local 2',
};
const acciones = (barberiaId: string) =>
  admin
    .selectFrom('auditoria')
    .select(['accion', 'usuario_id', 'antes', 'despues'])
    .where('barberia_id', '=', barberiaId)
    .orderBy('id')
    .execute();

test('el dueño edita los datos y queda registrado solo lo que cambió', async () => {
  const { navegador } = await iniciar();
  const { id, correo, barberias } = await sembrarPersona(['dueno']);
  const ajena = (await sembrarPersona(['dueno'])).barberias[0]!;
  const barberiaId = barberias[0]!;
  const dueno = navegador();
  await dueno.ingresar(correo);
  expect((await dueno.pedir('GET', '/barberia')).json()).toEqual({
    nombre: 'Barbería 1',
    nit: null,
    telefono: null,
    correo: null,
    ciudad: null,
    direccion: null,
  });

  // La dirección web no se cambia desde aquí, aunque venga en la petición.
  const cambio = { ...DATOS, slug: 'otra', moneda: 'USD', id: ajena, barberia_id: ajena };
  expect((await dueno.pedir('PATCH', '/barberia', cambio)).statusCode).toBe(204);
  const guardados = { ...DATOS, nit: '900123456-7', correo: 'hola@ladecima.co' };
  expect((await dueno.pedir('GET', '/barberia')).json()).toEqual(guardados);

  await dueno.pedir('PATCH', '/barberia', DATOS); // sin cambios: no se registra
  await dueno.pedir('PATCH', '/barberia', { ...DATOS, telefono: '', direccion: ' ' });
  const vacio = { nit: null, telefono: null, correo: null, ciudad: null, direccion: null };
  expect(await acciones(barberiaId)).toEqual([
    {
      accion: 'barberia.editar',
      usuario_id: id,
      antes: { nombre: 'Barbería 1', ...vacio },
      despues: guardados,
    },
    {
      accion: 'barberia.editar',
      usuario_id: id,
      antes: { telefono: DATOS.telefono, direccion: DATOS.direccion },
      despues: { telefono: null, direccion: null },
    },
  ]);

  const filas = await admin
    .selectFrom('barberias')
    .select(['id', 'slug', 'nombre'])
    .where('id', 'in', [barberiaId, ajena])
    .execute();
  expect(filas).toHaveLength(2);
  expect(filas).toContainEqual({ id: barberiaId, slug: barberiaId, nombre: 'La Décima' });
  expect(filas).toContainEqual({ id: ajena, slug: ajena, nombre: 'Barbería 1' });
  expect(await acciones(ajena)).toEqual([]);
});

test('el resto del equipo ve los datos, pero no los cambia', async () => {
  const { navegador } = await iniciar();
  for (const rol of ['barbero', 'recepcion'] as const) {
    const persona = navegador();
    await persona.ingresar((await sembrarPersona([rol])).correo);
    expect((await persona.pedir('GET', '/barberia')).statusCode).toBe(200);
    expect((await persona.pedir('PATCH', '/barberia', DATOS)).statusCode).toBe(403);
  }
});

test('dos cambios a la vez quedan registrados en orden', async () => {
  const { navegador } = await iniciar();
  const { correo, barberias } = await sembrarPersona(['dueno']);
  const dueno = navegador();
  await dueno.ingresar(correo);
  await dueno.pedir('PATCH', '/barberia', DATOS);
  await Promise.all(
    ['Uno', 'Dos', 'Tres'].map((nombre) => dueno.pedir('PATCH', '/barberia', { ...DATOS, nombre })),
  );
  const pasos = (await acciones(barberias[0]!)).slice(1) as unknown as {
    antes: { nombre: string };
    despues: { nombre: string };
  }[];
  expect(pasos).toHaveLength(3);
  expect(pasos.map((p) => p.antes.nombre)).toEqual([
    DATOS.nombre,
    ...pasos.slice(0, -1).map((p) => p.despues.nombre),
  ]);
});
