import type { Rol, esquemaCrearBarberia } from '@barberia/shared';
import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { EnviarCorreo } from '../../shared/correo.ts';
import { enAcceso, enBarberia, type Conexion } from '../../shared/db.ts';
import { ErrorApp } from '../../shared/errores.ts';
import { correoDeInvitacion, crearInvitacion } from '../invitaciones/invitaciones.ts';

const ROLES_DEL_DUENO: Rol[] = ['dueno'];

interface Envio {
  enviarCorreo: EnviarCorreo;
  appUrl: string;
}

/**
 * Registra una barbería e invita a su dueño (E1-01). Lo usa el equipo de la plataforma por
 * comando: el servidor web no tiene permiso para crear barberías, así que pide la conexión
 * dueña de la base. El correo va de último: si no sale, no queda nada creado.
 */
export function crearBarberia(
  dbDueno: Conexion,
  { enviarCorreo, appUrl }: Envio,
  { nombre, slug, ciudad, dueno, correo }: z.output<typeof esquemaCrearBarberia>,
): Promise<string> {
  const id = randomUUID();
  return dbDueno.transaction().execute(async (tx) => {
    await sql`select set_config('app.barberia_id', ${id}, true)`.execute(tx);
    const creada = await tx
      .insertInto('barberias')
      .values({ id, slug, nombre, ciudad })
      .onConflict((c) => c.column('slug').doNothing())
      .executeTakeFirst();
    if (!creada.numInsertedOrUpdatedRows) {
      throw new ErrorApp(409, 'No se creó nada.', { slug: 'Otra barbería ya usa esa dirección.' });
    }
    const sede = await tx
      .insertInto('sedes')
      .values({ barberia_id: id, nombre: 'Principal' })
      .returning('id')
      .executeTakeFirstOrThrow();
    const ficha = await tx
      .insertInto('personal')
      // Si además atiende clientes, lo marca en su ficha.
      .values({ barberia_id: id, sede_id: sede.id, nombre: dueno, atiende: false })
      .returning('id')
      .executeTakeFirstOrThrow();
    const roles = ROLES_DEL_DUENO;
    const token = await crearInvitacion(tx, {
      barberiaId: id,
      personalId: ficha.id,
      correo,
      roles,
    });
    await enviarCorreo(correoDeInvitacion(appUrl, { correo, barberia: nombre, roles, token }));
    return id;
  });
}

/** Envía otra vez la invitación del dueño, si venció o si el correo quedó mal escrito. */
export async function reenviarInvitacionDelDueno(
  db: Conexion,
  { enviarCorreo, appUrl }: Envio,
  { slug, correo }: { slug: string; correo: string },
): Promise<void> {
  const barberia = await enAcceso(db, (tx) =>
    tx.selectFrom('barberias').select(['id', 'nombre']).where('slug', '=', slug).executeTakeFirst(),
  );
  if (!barberia) throw new ErrorApp(404, 'No hay ninguna barbería con esa dirección.');
  return enBarberia(db, { barberiaId: barberia.id, usuarioId: null }, async (tx) => {
    const anterior = await tx
      .selectFrom('invitaciones as i')
      .innerJoin('personal as p', 'p.id', 'i.personal_id')
      .select('i.personal_id')
      .where('i.creado_por', 'is', null)
      .where('p.usuario_id', 'is', null)
      .orderBy('i.creado_en', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (!anterior) throw new ErrorApp(409, 'El dueño ya aceptó su invitación: puede ingresar.');
    const roles = ROLES_DEL_DUENO;
    const token = await crearInvitacion(tx, {
      barberiaId: barberia.id,
      personalId: anterior.personal_id,
      correo,
      roles,
    });
    await enviarCorreo(
      correoDeInvitacion(appUrl, { correo, barberia: barberia.nombre, roles, token }),
    );
  });
}
