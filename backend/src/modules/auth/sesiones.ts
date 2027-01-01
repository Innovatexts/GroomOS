import type { Rol, SesionActual } from '@barberia/shared';
import { sql } from 'kysely';
import { enAcceso, type Conexion, type Tx } from '../../shared/db.ts';
import { ErrorApp } from '../../shared/errores.ts';
import { crearToken, hashToken } from './secretos.ts';

export const DIAS_MAXIMOS = 30;
// Se cierra tras 7 días sin uso y, en todo caso, a los 30 días de haber ingresado.
const VENCE = sql<Date>`least(now() + interval '7 days', creado_en + make_interval(days => ${DIAS_MAXIMOS}))`;

export interface SesionActiva {
  id: string;
  usuarioId: string;
  /** null si no ha elegido barbería o si perdió el acceso a ella. */
  barberiaId: string | null;
  roles: Rol[];
  actual: SesionActual;
}

/** Barberías activas de la persona con sus roles, siempre leídos de la base. */
async function pertenencias(tx: Tx, usuarioId: string) {
  const filas = await tx
    .selectFrom('roles_usuario')
    .innerJoin('barberias', 'barberias.id', 'roles_usuario.barberia_id')
    .select(['barberias.id', 'barberias.nombre', 'roles_usuario.rol'])
    .where('roles_usuario.usuario_id', '=', usuarioId)
    .where('roles_usuario.activo', '=', true)
    .where('barberias.estado', '=', 'activa')
    .orderBy('barberias.nombre')
    .orderBy('barberias.id')
    .execute();
  const barberias = new Map<string, { id: string; nombre: string; roles: Rol[] }>();
  for (const { id, nombre, rol } of filas) {
    const barberia = barberias.get(id) ?? { id, nombre, roles: [] };
    barberia.roles.push(rol as Rol);
    barberias.set(id, barberia);
  }
  return [...barberias.values()];
}

export function abrirSesion(
  db: Conexion,
  usuarioId: string,
  origen: { ip: string; agente: string | undefined },
  barberiaId?: string,
): Promise<string> {
  const { token, hash } = crearToken();
  return enAcceso(db, async (tx) => {
    const barberias = await pertenencias(tx, usuarioId);
    await tx
      .insertInto('sesiones')
      .values({
        usuario_id: usuarioId,
        barberia_id: barberiaId ?? (barberias.length === 1 ? barberias[0]!.id : null),
        token_hash: hash,
        ip: origen.ip,
        agente: origen.agente?.slice(0, 300),
        expira_en: sql<Date>`now() + interval '7 days'`,
      })
      .execute();
    return token;
  });
}

export function buscarSesion(db: Conexion, token: string): Promise<SesionActiva | null> {
  return enAcceso(db, async (tx) => {
    const sesion = await tx
      .selectFrom('sesiones')
      .innerJoin('usuarios', 'usuarios.id', 'sesiones.usuario_id')
      .select([
        'sesiones.id',
        'sesiones.usuario_id',
        'sesiones.barberia_id',
        'usuarios.nombre',
        'usuarios.correo',
        'usuarios.telefono',
      ])
      .where('sesiones.token_hash', '=', hashToken(token))
      .where('sesiones.revocada_en', 'is', null)
      .where('sesiones.expira_en', '>', sql<Date>`now()`)
      .where('usuarios.activo', '=', true)
      .executeTakeFirst();
    if (!sesion) return null;

    // Renueva como mucho una vez por hora, para no escribir en cada petición.
    await tx
      .updateTable('sesiones')
      .set({ expira_en: VENCE })
      .where('id', '=', sesion.id)
      .where('expira_en', '<', sql<Date>`${VENCE} - interval '1 hour'`)
      .execute();

    const barberias = await pertenencias(tx, sesion.usuario_id);
    const activa = barberias.find(({ id }) => id === sesion.barberia_id);
    const roles = activa?.roles ?? [];
    const { nombre, correo, telefono } = sesion;
    return {
      id: sesion.id,
      usuarioId: sesion.usuario_id,
      barberiaId: activa?.id ?? null,
      roles,
      actual: {
        usuario: { nombre, correo, telefono },
        barberia: activa ? { id: activa.id, nombre: activa.nombre } : null,
        roles,
        barberias: barberias.map((b) => ({ id: b.id, nombre: b.nombre })),
      },
    };
  });
}

export function elegirBarberia(db: Conexion, sesion: SesionActiva, barberiaId: string) {
  // El mismo mensaje exista o no la barbería.
  if (!sesion.actual.barberias.some(({ id }) => id === barberiaId)) {
    throw new ErrorApp(404, 'No perteneces a esa barbería.');
  }
  return enAcceso(db, (tx) =>
    tx
      .updateTable('sesiones')
      .set({ barberia_id: barberiaId })
      .where('id', '=', sesion.id)
      .execute(),
  );
}

export async function cerrarSesion(db: Conexion, token: string) {
  await enAcceso(db, (tx) =>
    tx
      .updateTable('sesiones')
      .set({ revocada_en: sql<Date>`now()` })
      .where('token_hash', '=', hashToken(token))
      .where('revocada_en', 'is', null)
      .execute(),
  );
}

export async function cerrarSesiones(tx: Tx, usuarioId: string, salvo?: string) {
  let consulta = tx
    .updateTable('sesiones')
    .set({ revocada_en: sql<Date>`now()` })
    .where('usuario_id', '=', usuarioId)
    .where('revocada_en', 'is', null);
  if (salvo) consulta = consulta.where('id', '!=', salvo);
  await consulta.execute();
}
