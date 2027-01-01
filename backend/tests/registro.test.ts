import { sql } from 'kysely';
import { expect, test } from 'vitest';
import { crearBarberia, reenviarInvitacionDelDueno } from '../src/modules/barberia/registro.ts';
import type { Mensaje } from '../src/shared/correo.ts';
import { APP_URL, CLAVE, codigoDelCorreo, iniciar, registrarBarberia } from './app.ts';
import { admin, db } from './datos.ts';

test('registrar crea la barbería, su sede, la ficha del dueño y la invitación', async () => {
  const { id, slug, correo, mensaje, token } = await registrarBarberia();
  const { rows } = await sql`
    select b.slug, b.nombre, b.ciudad, b.estado, s.nombre as sede, p.nombre as dueno,
           p.usuario_id, i.correo, i.roles, i.creado_por, i.expira_en - i.creado_en = '7 days' as vence
      from barberias b
      join sedes s on s.barberia_id = b.id
      join personal p on p.sede_id = s.id
      join invitaciones i on i.personal_id = p.id
     where b.id = ${id}`.execute(admin);
  expect(rows).toEqual([
    {
      slug,
      nombre: 'Barbería Nueva',
      ciudad: 'Medellín',
      estado: 'activa',
      sede: 'Principal',
      dueno: 'Camila',
      usuario_id: null,
      correo,
      roles: ['dueno'],
      creado_por: null,
      vence: true,
    },
  ]);
  expect(mensaje.para).toBe(correo);
  expect(mensaje.texto).toContain('como dueño.');
  expect(mensaje.texto).toContain(`${APP_URL}/invitacion#${token}`);
  // El código solo existe en el correo.
  const copia = await sql`select 1 from invitaciones i where strpos(i::text, ${token}) > 0`.execute(
    admin,
  );
  expect(copia.rows).toEqual([]);
  // Y la cuenta no existe hasta que acepte.
  expect(await admin.selectFrom('usuarios').where('correo', '=', correo).execute()).toEqual([]);
});

const cuantas = async () =>
  (
    await admin
      .selectFrom('barberias')
      .select(sql<number>`count(*) filter (where nombre = 'Barbería Fallida')::int`.as('n'))
      .executeTakeFirstOrThrow()
  ).n;

test('si la dirección web ya existe o el correo no sale, no queda nada creado', async () => {
  const { slug } = await registrarBarberia();
  const correos: Mensaje[] = [];
  const datos = {
    nombre: 'Barbería Fallida',
    ciudad: 'Cali',
    dueno: 'Luis',
    correo: 'l@ejemplo.co',
  };
  const guardar = (mensaje: Mensaje) => Promise.resolve(void correos.push(mensaje));
  await expect(
    crearBarberia(admin, { appUrl: APP_URL, enviarCorreo: guardar }, { ...datos, slug }),
  ).rejects.toMatchObject({ campos: { slug: 'Otra barbería ya usa esa dirección.' } });
  expect(correos).toEqual([]);

  const sinCorreo = () => Promise.reject(new Error('sin conexión'));
  await expect(
    crearBarberia(
      admin,
      { appUrl: APP_URL, enviarCorreo: sinCorreo },
      { ...datos, slug: 'barberia-fallida' },
    ),
  ).rejects.toThrow('sin conexión');
  expect(await cuantas()).toBe(0);
});

test('reenviar cambia el correo y mata el enlace anterior, hasta que el dueño acepte', async () => {
  const { navegador } = await iniciar();
  const { slug, token } = await registrarBarberia();
  const correos: Mensaje[] = [];
  const reenviar = (datos: { slug: string; correo: string }) =>
    reenviarInvitacionDelDueno(
      db,
      { appUrl: APP_URL, enviarCorreo: (mensaje) => Promise.resolve(void correos.push(mensaje)) },
      datos,
    );
  const correo = `corregido-${slug}@ejemplo.co`;
  await reenviar({ slug, correo });
  expect(correos[0]!.para).toBe(correo);

  const persona = navegador();
  const consultar = (con: string) =>
    persona.pedir('POST', '/invitaciones/consultar', { token: con });
  expect((await consultar(token)).statusCode).toBe(410);
  const nuevo = codigoDelCorreo(correos[0]!);
  expect((await consultar(nuevo)).json()).toMatchObject({ correo });
  await persona.pedir('POST', '/invitaciones/aceptar', {
    token: nuevo,
    nombre: 'Camila',
    contrasena: CLAVE,
  });

  await expect(reenviar({ slug, correo })).rejects.toThrow(/ya aceptó/);
  await expect(reenviar({ slug: 'no-existe', correo })).rejects.toThrow(/No hay ninguna barbería/);
  expect(correos).toHaveLength(1);
});
