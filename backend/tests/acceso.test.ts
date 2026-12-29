import { sql } from 'kysely';
import { expect, test, vi } from 'vitest';
import { hashToken } from '../src/modules/auth/secretos.ts';
import { APP_URL, CLAVE, ipNueva, iniciar, sembrarPersona } from './app.ts';
import { admin } from './datos.ts';

const NUEVA = 'otra clave distinta';
const enMinutos = (minutos: number) => sql<Date>`now() + make_interval(mins => ${minutos})`;

test('ingresar abre una sesión con cookie protegida y guarda solo el hash', async () => {
  const { app, navegador } = await iniciar();
  const { id, correo, barberias } = await sembrarPersona(['dueno', 'barbero']);
  const persona = navegador();
  const respuesta = await persona.ingresar(` ${correo.toUpperCase()} `);
  expect(respuesta.statusCode).toBe(204);
  expect(respuesta.headers['set-cookie']).toMatch(/; Path=\/; HttpOnly; SameSite=Lax$/);

  const token = respuesta.cookies[0]!.value;
  const guardada = await admin
    .selectFrom('sesiones')
    .select(['token_hash', sql<string>`host(ip)`.as('ip')])
    .where('usuario_id', '=', id)
    .executeTakeFirstOrThrow();
  expect(guardada).toEqual({ token_hash: hashToken(token), ip: persona.ip });

  const sesion = await persona.pedir('GET', '/sesion');
  expect(sesion.headers['cache-control']).toBe('no-store');
  const barberia = { id: barberias[0], nombre: 'Barbería 1' };
  expect(sesion.json()).toEqual({
    usuario: { nombre: 'Ana', correo, telefono: null },
    barberia,
    roles: expect.toSatisfy((r: string[]) => r.sort().join() === 'barbero,dueno') as string[],
    barberias: [barberia],
  });
  expect(app.nombreCookie).toBe('sesion');
});

test('con https la cookie exige conexión segura', async () => {
  const appUrl = 'https://app.ejemplo.co';
  const { app } = await iniciar({ appUrl });
  const { correo } = await sembrarPersona(['dueno']);
  const respuesta = await app.inject({
    method: 'POST',
    url: '/sesion',
    headers: { origin: appUrl, 'x-forwarded-for': ipNueva() },
    payload: { correo, contrasena: CLAVE },
  });
  expect(respuesta.headers['set-cookie']).toMatch(/^__Host-sesion=.+; HttpOnly; Secure;/);
});

test('el rechazo es idéntico sea cual sea el motivo', async () => {
  const { navegador } = await iniciar();
  const [errada, inactiva, sinClave] = [
    await sembrarPersona(['dueno']),
    await sembrarPersona(['dueno']),
    await sembrarPersona(['dueno']),
  ];
  const cambiar = (id: string, datos: { activo: false } | { contrasena_hash: null }) =>
    admin.updateTable('usuarios').set(datos).where('id', '=', id).execute();
  await cambiar(inactiva.id, { activo: false });
  await cambiar(sinClave.id, { contrasena_hash: null });
  const respuestas = [
    await navegador().ingresar(errada.correo, 'equivocada'),
    await navegador().ingresar('nadie@ejemplo.co'),
    await navegador().ingresar(inactiva.correo),
    await navegador().ingresar(sinClave.correo),
  ];
  for (const respuesta of respuestas) {
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ mensaje: 'El correo o la contraseña no son correctos.' });
    expect(respuesta.cookies).toEqual([]);
  }
});

test('cinco fallos bloquean ese correo en ese lugar durante 15 minutos', async () => {
  const { navegador } = await iniciar();
  const { correo } = await sembrarPersona(['dueno']);
  const persona = navegador();
  for (let i = 0; i < 4; i++) await persona.ingresar(correo, 'equivocada');
  expect((await persona.ingresar(correo)).statusCode).toBe(204); // acertar reinicia la cuenta
  for (let i = 0; i < 5; i++) {
    expect((await persona.ingresar(correo, 'equivocada')).statusCode).toBe(401);
  }
  const bloqueada = await persona.ingresar(correo);
  expect(bloqueada.statusCode).toBe(429);
  expect(bloqueada.json()).toEqual({
    mensaje: 'Demasiados intentos. Espera 15 minutos o crea una contraseña nueva.',
  });
  expect((await navegador().ingresar(correo)).statusCode).toBe(204); // desde otro lugar sí entra

  await admin
    .updateTable('intentos_acceso')
    .set({ creado_en: enMinutos(-16) })
    .where('correo', '=', correo)
    .execute();
  expect((await persona.ingresar(correo)).statusCode).toBe(204);
});

test('muchos intentos a la vez no superan el límite', async () => {
  const { navegador } = await iniciar();
  const { correo } = await sembrarPersona(['dueno']);
  const persona = navegador();
  const estados = await Promise.all(
    Array.from({ length: 20 }, async () => (await persona.ingresar(correo, 'mala')).statusCode),
  );
  expect(estados.filter((estado) => estado === 401)).toHaveLength(5);
  expect(estados.filter((estado) => estado === 429)).toHaveLength(15);
});

test('hay un límite por lugar y otro por correo desde cualquier lugar', async () => {
  const { navegador } = await iniciar();
  const { correo } = await sembrarPersona(['dueno']);
  const otra = await sembrarPersona(['dueno']);
  const lleno = navegador();
  const fallos = (dato: (i: number) => { correo: string; ip: string }) =>
    admin
      .insertInto('intentos_acceso')
      .values(Array.from({ length: 50 }, (_, i) => ({ ...dato(i), exitoso: false })))
      .execute();

  await fallos((i) => ({ correo: `${i}@ejemplo.co`, ip: lleno.ip }));
  expect((await lleno.ingresar(correo)).statusCode).toBe(429);
  expect((await navegador().ingresar(correo)).statusCode).toBe(204);

  await fallos(() => ({ correo: otra.correo, ip: ipNueva() }));
  const bloqueada = await navegador().ingresar(otra.correo);
  expect(bloqueada.statusCode).toBe(429);
  expect(bloqueada.json()).toMatchObject({ mensaje: expect.stringContaining('1 hora') as string });
});

test('solo se acepta la IP que informa un proxy confiable', async () => {
  const { app } = await iniciar();
  const directa = ipNueva();
  const { correo } = await sembrarPersona(['dueno']);
  const ingresar = (remoteAddress: string, reenviada: string) =>
    app.inject({
      method: 'POST',
      url: '/sesion',
      remoteAddress,
      headers: { origin: APP_URL, 'x-forwarded-for': reenviada },
      payload: { correo, contrasena: 'equivocada' },
    });
  await ingresar(directa, '203.0.113.1'); // llega sin proxy y dice ser otra
  await ingresar('127.0.0.1', `203.0.113.1, ${directa}`); // miente antes de pasar por el proxy
  const ips = await admin
    .selectFrom('intentos_acceso')
    .select(sql<string>`host(ip)`.as('ip'))
    .where('correo', '=', correo)
    .execute();
  expect(ips.map(({ ip }) => ip)).toEqual([directa, directa]);
});

test('la sesión se renueva con el uso, hasta 30 días', async () => {
  const { navegador } = await iniciar();
  const { id, correo } = await sembrarPersona(['dueno']);
  const persona = navegador();
  await persona.ingresar(correo);
  const DIA = 24 * 60;
  const poner = (creada: number, vence: number) =>
    admin
      .updateTable('sesiones')
      .set({ creado_en: enMinutos(creada), expira_en: enMinutos(vence) })
      .where('usuario_id', '=', id)
      .execute();
  const usar = async () => {
    const { statusCode } = await persona.pedir('GET', '/sesion');
    const { dias } = await admin
      .selectFrom('sesiones')
      .select(sql<number>`round(extract(epoch from expira_en - now()) / 86400)::int`.as('dias'))
      .where('usuario_id', '=', id)
      .executeTakeFirstOrThrow();
    return [statusCode, dias];
  };
  await poner(-5 * DIA, 2 * DIA);
  expect(await usar()).toEqual([200, 7]);
  await poner(-28 * DIA, 1 * DIA);
  expect(await usar()).toEqual([200, 2]);
  await poner(-8 * DIA, -1);
  expect((await usar())[0]).toBe(401);
});

test('salir cierra esta sesión; salir de todos los dispositivos, todas', async () => {
  const { navegador } = await iniciar();
  const { correo } = await sembrarPersona(['dueno']);
  const [celular, computador] = [navegador(), navegador()];
  await celular.ingresar(correo);
  await computador.ingresar(correo);
  const copiada = navegador();
  copiada.cookie = celular.cookie;
  const estado = async (quien: typeof celular) => (await quien.pedir('GET', '/sesion')).statusCode;

  expect((await celular.pedir('DELETE', '/sesion')).statusCode).toBe(204);
  expect(celular.cookie).toBe('');
  expect(await estado(copiada)).toBe(401);
  expect(await estado(computador)).toBe(200);

  await celular.ingresar(correo);
  expect((await computador.pedir('DELETE', '/sesiones')).statusCode).toBe(204);
  expect(await estado(celular)).toBe(401);
});

test('desactivar a una persona cierra su acceso de inmediato', async () => {
  const { navegador } = await iniciar();
  const { id, correo } = await sembrarPersona(['dueno']);
  const persona = navegador();
  await persona.ingresar(correo);
  await admin.updateTable('usuarios').set({ activo: false }).where('id', '=', id).execute();
  expect((await persona.pedir('GET', '/sesion')).statusCode).toBe(401);
});

test('recuperar la contraseña: el enlace sirve una vez y cierra las sesiones', async () => {
  const { app, correos, navegador } = await iniciar();
  const { id, correo } = await sembrarPersona(['dueno']);
  const abierta = navegador();
  await abierta.ingresar(correo);
  const persona = navegador();
  for (let i = 0; i < 6; i++) await persona.ingresar(correo, 'olvidada');

  const pedir = () => persona.pedir('POST', '/contrasena/olvido', { correo });
  expect((await pedir()).statusCode).toBe(202);
  expect((await pedir()).statusCode).toBe(202);
  await vi.waitFor(() => expect(correos).toHaveLength(2));
  expect(correos[0]!.para).toBe(correo);
  const [token, segundo] = correos.map(({ texto }) => /#([\w-]+)$/m.exec(texto)![1]!);
  expect(correos[0]!.texto).toContain(`${APP_URL}/nueva-contrasena#${token}`);
  const { rows } = await sql`select 1 from tokens_usuario t
    where usuario_id = ${id} and strpos(t::text, ${token}) > 0`.execute(admin);
  expect(rows).toEqual([]);

  const usar = (con: string, contrasena = NUEVA) =>
    persona.pedir('POST', '/contrasena/restablecer', { token: con, contrasena });
  expect((await usar(token!, 'corta')).json()).toEqual({
    mensaje: 'Revisa los datos marcados.',
    campos: { contrasena: 'Usa al menos 10 caracteres.' },
  });
  const estados = await Promise.all([usar(token!), usar(token!)]);
  expect(estados.map((r) => r.statusCode).sort()).toEqual([204, 410]);
  expect((await usar(segundo!)).statusCode).toBe(410); // los demás enlaces también mueren
  expect((await usar('inventado')).statusCode).toBe(410);

  expect((await abierta.pedir('GET', '/sesion')).statusCode).toBe(401);
  expect((await persona.ingresar(correo)).statusCode).toBe(401); // la anterior ya no sirve
  expect((await persona.ingresar(correo, NUEVA)).statusCode).toBe(204); // y ya no está bloqueada
  await app.close();
});

test('un enlace vence en una hora', async () => {
  const { correos, navegador } = await iniciar();
  const { id, correo } = await sembrarPersona(['dueno']);
  const persona = navegador();
  await persona.pedir('POST', '/contrasena/olvido', { correo });
  await vi.waitFor(() => expect(correos).toHaveLength(1));
  const { minutos } = await admin
    .selectFrom('tokens_usuario')
    .select(sql<number>`round(extract(epoch from expira_en - now()) / 60)::int`.as('minutos'))
    .where('usuario_id', '=', id)
    .executeTakeFirstOrThrow();
  expect(minutos).toBe(60);
  await admin
    .updateTable('tokens_usuario')
    .set({ expira_en: enMinutos(-1) })
    .where('usuario_id', '=', id)
    .execute();
  const token = correos[0]!.texto.split('#')[1]!.split('\n')[0]!;
  const respuesta = await persona.pedir('POST', '/contrasena/restablecer', {
    token,
    contrasena: NUEVA,
  });
  expect(respuesta.statusCode).toBe(410);
});

test('pedir el enlace no revela quién tiene cuenta ni llena el buzón', async () => {
  const { app, correos, navegador } = await iniciar();
  const { correo } = await sembrarPersona(['dueno']);
  const pedir = (a: string) => navegador().pedir('POST', '/contrasena/olvido', { correo: a });
  const [registrada, desconocida] = [await pedir(correo), await pedir('nadie@ejemplo.co')];
  expect(registrada.statusCode).toBe(202);
  expect([desconocida.statusCode, desconocida.body]).toEqual([202, registrada.body]);
  await Promise.all(Array.from({ length: 6 }, () => pedir(correo)));
  await app.close(); // espera los envíos en curso
  expect(correos).toHaveLength(3);
});

test('si el correo no sale, la respuesta es la misma', async () => {
  const { app, navegador } = await iniciar({
    enviarCorreo: () => Promise.reject(new Error('sin conexión')),
  });
  const { correo } = await sembrarPersona(['dueno']);
  const respuesta = await navegador().pedir('POST', '/contrasena/olvido', { correo });
  expect(respuesta.statusCode).toBe(202);
  await app.close();
});

test('mi cuenta: cambia nombre y teléfono, nunca el correo', async () => {
  const { navegador } = await iniciar();
  const { correo } = await sembrarPersona(['barbero']);
  const persona = navegador();
  await persona.ingresar(correo);
  const datos = { nombre: ' Ana María ', telefono: '300 555 0142', correo: 'otro@ejemplo.co' };
  expect((await persona.pedir('PATCH', '/cuenta', datos)).statusCode).toBe(204);
  expect((await persona.pedir('GET', '/sesion')).json()).toMatchObject({
    usuario: { nombre: 'Ana María', telefono: '300 555 0142', correo },
  });
  const vacia = await persona.pedir('PATCH', '/cuenta', { nombre: ' ', telefono: '' });
  expect(vacia.statusCode).toBe(422);
  expect(vacia.json()).toMatchObject({ campos: { nombre: 'Completa este campo.' } });
});

test('cambiar la contraseña pide la actual y cierra los demás dispositivos', async () => {
  const { navegador } = await iniciar();
  const { correo } = await sembrarPersona(['barbero']);
  const [persona, otro] = [navegador(), navegador()];
  await persona.ingresar(correo);
  await otro.ingresar(correo);
  const cambiar = (actual: string) =>
    persona.pedir('PUT', '/cuenta/contrasena', { actual, contrasena: NUEVA });
  const errada = await cambiar('equivocada');
  expect(errada.statusCode).toBe(422);
  expect(errada.json()).toMatchObject({ campos: { actual: 'No es tu contraseña actual.' } });
  expect((await cambiar(CLAVE)).statusCode).toBe(204);
  expect((await persona.pedir('GET', '/sesion')).statusCode).toBe(200);
  expect((await otro.pedir('GET', '/sesion')).statusCode).toBe(401);
  expect((await otro.ingresar(correo, NUEVA)).statusCode).toBe(204);
});
