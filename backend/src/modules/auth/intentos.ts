import { sql } from 'kysely';
import { enAcceso, type Conexion } from '../../shared/db.ts';
import { ErrorApp } from '../../shared/errores.ts';

const POR_CORREO_Y_LUGAR = 5; // en 15 minutos
const POR_LUGAR = 50; // en 15 minutos: todo el equipo de una barbería comparte internet
const POR_CORREO = 50; // en 1 hora, desde cualquier lugar: cubre a quien cambia o falsea su IP

/**
 * Anota el intento como fallido ANTES de revisar la contraseña. Así muchos intentos
 * simultáneos no alcanzan a pasar el límite.
 */
export function reservarIntento(db: Conexion, correo: string, ip: string): Promise<string> {
  return enAcceso(db, async (tx) => {
    // De a uno por correo y por lugar. Siempre en este orden, para que no se bloqueen entre sí.
    await sql`select pg_advisory_xact_lock(hashtextextended(${`correo:${correo}`}, 0))`.execute(tx);
    await sql`select pg_advisory_xact_lock(hashtextextended(${`ip:${ip}`}, 0))`.execute(tx);
    const { rows } = await sql<{ par: number; lugar: number; correo: number }>`
      select
        (select count(*)::int from intentos_acceso
          where correo = ${correo} and ip = ${ip} and not exitoso
            and creado_en > greatest(
              now() - interval '15 minutes',
              (select max(creado_en) from intentos_acceso
                where correo = ${correo} and ip = ${ip} and exitoso))) as par,
        (select count(*)::int from intentos_acceso
          where ip = ${ip} and not exitoso
            and creado_en > now() - interval '15 minutes') as lugar,
        (select count(*)::int from intentos_acceso
          where correo = ${correo} and not exitoso
            and creado_en > now() - interval '1 hour') as correo`.execute(tx);
    const n = rows[0]!;
    if (n.par >= POR_CORREO_Y_LUGAR || n.lugar >= POR_LUGAR || n.correo >= POR_CORREO) {
      const espera = n.correo >= POR_CORREO ? '1 hora' : '15 minutos';
      throw new ErrorApp(429, `Demasiados intentos. Espera ${espera} o crea una contraseña nueva.`);
    }
    const { id } = await tx
      .insertInto('intentos_acceso')
      .values({ correo, ip, exitoso: false })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  });
}

export async function confirmarIntento(db: Conexion, id: string, correo: string, ip: string) {
  await enAcceso(db, async (tx) => {
    await tx.deleteFrom('intentos_acceso').where('id', '=', id).execute();
    await tx.insertInto('intentos_acceso').values({ correo, ip, exitoso: true }).execute();
    await sql`delete from intentos_acceso where creado_en < now() - interval '1 day'`.execute(tx);
  });
}
