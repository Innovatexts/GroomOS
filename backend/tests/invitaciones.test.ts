import { sql } from 'kysely';
import { expect, test } from 'vitest';
import { crearInvitacion } from '../src/modules/invitaciones/invitaciones.ts';
import { enBarberia } from '../src/shared/db.ts';
import { CLAVE, iniciar, registrarBarberia, sembrarPersona } from './app.ts';
import { admin, db, sembrarBarberia } from './datos.ts';

type Navegador = ReturnType<Awaited<ReturnType<typeof iniciar>>['navegador']>;
const consultar = (persona: Navegador, token: string) =>
  persona.pedir('POST', '/invitaciones/consultar', { token });
const aceptar = (persona: Navegador, token: string, datos: object = {}) =>
  persona.pedir('POST', '/invitaciones/aceptar', {
    token,
    nombre: 'Camila Ríos',
    contrasena: CLAVE,
    ...datos,
  });
const rolesEn = (barberiaId: string) =>
  admin
    .selectFrom('roles_usuario as r')
    .innerJoin('usuarios as u', 'u.id', 'r.usuario_id')
    .select(['u.correo', 'r.rol', 'r.activo'])
    .where('r.barberia_id', '=', barberiaId)
    .orderBy('r.rol')
    .execute();

test('sin cuenta: la crea, entra a la barbería y queda el registro', async () => {
  const { navegador } = await iniciar();
  const { id, correo, token } = await registrarBarberia();
  const persona = navegador();
  expect((await consultar(persona, token)).json()).toEqual({
    barberia: 'Barbería Nueva',
    roles: ['dueno'],
    correo,
    tieneCuenta: false,
  });
  expect(await rolesEn(id)).toEqual([]);

  const debil = await aceptar(persona, token, { nombre: ' ', contrasena: 'corta' });
  expect([debil.statusCode, debil.json()]).toEqual([
    422,
    {
      mensaje: 'Revisa los datos marcados.',
      campos: { nombre: 'Completa este campo.', contrasena: 'Usa al menos 10 caracteres.' },
    },
  ]);

  expect((await aceptar(persona, token)).statusCode).toBe(204);
  expect((await persona.pedir('GET', '/sesion')).json()).toMatchObject({
    usuario: { nombre: 'Camila Ríos', correo },
    barberia: { id, nombre: 'Barbería Nueva' },
    roles: ['dueno'],
  });
  const { rows } = await sql`
    select u.correo_verificado_en is not null as verificado, p.nombre as ficha, a.accion,
           a.entidad_id = p.id as de_la_ficha, a.usuario_id = u.id as por_ella, a.despues, host(a.ip) as ip
      from usuarios u
      join personal p on p.usuario_id = u.id
      join auditoria a on a.barberia_id = p.barberia_id
     where u.correo = ${correo}`.execute(admin);
  expect(rows).toEqual([
    {
      verificado: true,
      ficha: 'Camila',
      accion: 'acceso.aceptar_invitacion',
      de_la_ficha: true,
      por_ella: true,
      despues: { roles: ['dueno'] },
      ip: persona.ip,
    },
  ]);

  for (const respuesta of [await consultar(persona, token), await aceptar(persona, token)]) {
    expect(respuesta.statusCode).toBe(410);
    expect(respuesta.json()).toMatchObject({
      mensaje: expect.stringContaining('ya se usó') as string,
    });
  }
});

test('con cuenta: pide la contraseña de siempre y no cambia sus datos', async () => {
  const { navegador } = await iniciar();
  const existente = await sembrarPersona(['barbero']);
  const { id, token } = await registrarBarberia(existente.correo);
  const persona = navegador();
  expect((await consultar(persona, token)).json()).toMatchObject({ tieneCuenta: true });

  const errada = await aceptar(persona, token, { contrasena: 'otra contraseña larga' });
  expect([errada.statusCode, errada.json()]).toEqual([
    422,
    {
      mensaje: 'Revisa los datos marcados.',
      campos: { contrasena: 'No es la contraseña de tu cuenta.' },
    },
  ]);
  expect(persona.cookie).toBe('');
  expect(await rolesEn(id)).toEqual([]);

  expect((await aceptar(persona, token, { nombre: 'Otro nombre' })).statusCode).toBe(204);
  const sesion = (await persona.pedir('GET', '/sesion')).json<{ barberias: { id: string }[] }>();
  // Entra directo a la que la invitó, aunque trabaje en varias.
  expect(sesion).toMatchObject({ usuario: { nombre: 'Ana' }, barberia: { id }, roles: ['dueno'] });
  expect(sesion.barberias.map((b) => b.id).sort()).toEqual([existente.barberias[0], id].sort());
});

test('adivinar la contraseña desde una invitación tiene el mismo límite', async () => {
  const { navegador } = await iniciar();
  const { correo } = await sembrarPersona([]);
  const { token } = await registrarBarberia(correo);
  const persona = navegador();
  for (let i = 0; i < 5; i++) {
    expect((await aceptar(persona, token, { contrasena: 'equivocada' })).statusCode).toBe(422);
  }
  expect((await aceptar(persona, token)).statusCode).toBe(429);
  expect((await persona.ingresar(correo)).statusCode).toBe(429);
});

test('una invitación vencida, anulada o de una barbería suspendida dice a quién pedir otra', async () => {
  const { navegador } = await iniciar();
  const persona = navegador();
  const invitacion = (id: string, datos: { expira_en: Date } | { anulada_en: Date }) =>
    admin.updateTable('invitaciones').set(datos).where('barberia_id', '=', id).execute();
  const [vencida, anulada, suspendida] = [
    await registrarBarberia(),
    await registrarBarberia(),
    await registrarBarberia(),
  ];
  await invitacion(vencida.id, { expira_en: new Date() });
  await invitacion(anulada.id, { anulada_en: new Date() });
  await admin
    .updateTable('barberias')
    .set({ estado: 'suspendida' })
    .where('id', '=', suspendida.id)
    .execute();
  for (const { token, correo } of [vencida, anulada, suspendida]) {
    for (const respuesta of [await consultar(persona, token), await aceptar(persona, token)]) {
      expect([respuesta.statusCode, respuesta.json()]).toEqual([
        410,
        { mensaje: 'Esta invitación venció o fue anulada. Pídele otra al equipo de GroomOS.' },
      ]);
    }
    expect((await persona.ingresar(correo)).statusCode).toBe(401); // no se creó la cuenta
  }

  // Si la creó el dueño, se le pide a él.
  const barberia = await sembrarBarberia();
  const token = await enBarberia(db, barberia.contexto, (tx) =>
    crearInvitacion(tx, {
      barberiaId: barberia.id,
      personalId: barberia.barbero,
      correo: `${barberia.barbero}@ejemplo.co`,
      roles: ['barbero'],
    }),
  );
  await invitacion(barberia.id, { expira_en: new Date() });
  expect((await consultar(persona, token)).json()).toEqual({
    mensaje: 'Esta invitación venció o fue anulada. Pídele otra al dueño de Barbería.',
  });

  const inventada = await consultar(persona, 'inventada');
  expect([inventada.statusCode, inventada.json()]).toEqual([
    404,
    { mensaje: 'Este enlace no es válido. Ábrelo de nuevo desde el correo.' },
  ]);
  expect((await aceptar(persona, 'inventada')).statusCode).toBe(404);
});

test('abrir el enlace dos veces a la vez crea una sola cuenta', async () => {
  const { navegador } = await iniciar();
  const { id, correo, token } = await registrarBarberia();
  const respuestas = await Promise.all([
    aceptar(navegador(), token),
    aceptar(navegador(), token, { contrasena: 'otra contraseña larga' }),
  ]);
  const estados = respuestas.map((r) => r.statusCode).sort();
  expect(estados[0]).toBe(204);
  expect([409, 410, 422]).toContain(estados[1]);
  expect(await rolesEn(id)).toEqual([{ correo, rol: 'dueno', activo: true }]);
});

test('dos barberías que invitan a la misma persona nueva comparten su cuenta', async () => {
  const { navegador } = await iniciar();
  const una = await registrarBarberia();
  const otra = await registrarBarberia(una.correo);
  const persona = navegador();
  const respuestas = await Promise.all([una, otra].map(({ token }) => aceptar(persona, token)));
  for (const [i, { token }] of [una, otra].entries()) {
    const { statusCode } = respuestas[i]!;
    if (statusCode === 204) continue;
    expect(statusCode).toBe(409); // la otra creó la cuenta primero: el enlace sigue sirviendo
    expect((await aceptar(persona, token)).statusCode).toBe(204);
  }
  for (const { id } of [una, otra]) {
    expect(await rolesEn(id)).toEqual([{ correo: una.correo, rol: 'dueno', activo: true }]);
  }
});

test('si algo impide dar el acceso, no cambia nada', async () => {
  const { navegador } = await iniciar();
  const barberia = await sembrarBarberia();
  const persona = navegador();
  const invitar = (correo: string) =>
    enBarberia(db, barberia.contexto, (tx) =>
      crearInvitacion(tx, {
        barberiaId: barberia.id,
        personalId: barberia.barbero,
        correo,
        roles: ['barbero'],
      }),
    );
  // La persona ya tiene otra ficha en la misma barbería.
  const conFicha = await sembrarPersona([]);
  await admin
    .insertInto('personal')
    .values({
      barberia_id: barberia.id,
      sede_id: barberia.sede,
      nombre: 'Ana',
      usuario_id: conFicha.id,
    })
    .execute();
  const token = await invitar(conFicha.correo);
  expect((await aceptar(persona, token)).statusCode).toBe(409);
  expect((await consultar(persona, token)).statusCode).toBe(200); // no se gastó

  // La ficha se desactivó después de invitar.
  const nueva = `${barberia.cliente}@ejemplo.co`;
  const otro = await invitar(nueva);
  await admin
    .updateTable('personal')
    .set({ activo: false })
    .where('id', '=', barberia.barbero)
    .execute();
  expect((await aceptar(persona, otro)).statusCode).toBe(410);
  expect(await admin.selectFrom('usuarios').where('correo', '=', nueva).execute()).toEqual([]);
  expect((await rolesEn(barberia.id)).map(({ rol }) => rol)).toEqual(['dueno']);
});

test('quien invita no ve la cuenta de la otra persona hasta que acepta', async () => {
  const { navegador } = await iniciar();
  const barberia = await sembrarBarberia();
  const { correo } = await sembrarPersona(['barbero']);
  const token = await enBarberia(db, barberia.contexto, (tx) =>
    crearInvitacion(tx, {
      barberiaId: barberia.id,
      personalId: barberia.barbero,
      correo,
      roles: ['barbero', 'recepcion'],
    }),
  );
  const buscar = () =>
    enBarberia(db, barberia.contexto, (tx) =>
      tx.selectFrom('usuarios').select('nombre').where('correo', '=', correo).execute(),
    );
  expect(await buscar()).toEqual([]);
  expect((await aceptar(navegador(), token)).statusCode).toBe(204);
  expect(await buscar()).toEqual([{ nombre: 'Ana' }]);
});

test('una invitación enviada no cambia de correo ni de roles, y su código no se lee', async () => {
  const barberia = await sembrarBarberia();
  const en = <T>(accion: Parameters<typeof enBarberia<T>>[2]) =>
    enBarberia(db, barberia.contexto, accion);
  const datos = {
    barberiaId: barberia.id,
    personalId: barberia.barbero,
    correo: 'a@ejemplo.co',
    roles: ['barbero' as const],
  };
  await en((tx) => crearInvitacion(tx, datos));
  const prohibido = /permission denied/;
  await expect(
    en((tx) =>
      tx
        .updateTable('invitaciones')
        .set({ roles: ['dueno'] })
        .execute(),
    ),
  ).rejects.toThrow(prohibido);
  await expect(
    en((tx) => tx.updateTable('invitaciones').set({ correo: 'b@ejemplo.co' }).execute()),
  ).rejects.toThrow(prohibido);
  await expect(
    en((tx) => tx.selectFrom('invitaciones').select('token_hash').execute()),
  ).rejects.toThrow(prohibido);

  // Anulada es para siempre, y reenviar deja una sola pendiente.
  await en((tx) => crearInvitacion(tx, datos));
  const revivir = await en((tx) =>
    tx
      .updateTable('invitaciones')
      .set({ anulada_en: null })
      .where('anulada_en', 'is not', null)
      .executeTakeFirst(),
  );
  expect(revivir.numUpdatedRows).toBe(0n);
  const estados = await admin
    .selectFrom('invitaciones')
    .select('anulada_en')
    .where('barberia_id', '=', barberia.id)
    .execute();
  expect(estados.filter((i) => i.anulada_en === null)).toHaveLength(1);
  expect(estados).toHaveLength(2);
});
