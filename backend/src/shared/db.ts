import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely';
import pg from 'pg';
import type { DB } from './db.tipos.ts';

export type Conexion = Kysely<DB>;
export type Tx = Transaction<DB>;

export interface Contexto {
  barberiaId: string;
  /** null: actúa el equipo de la plataforma, desde un comando. */
  usuarioId: string | null;
}

export function crearConexion(url: string): Conexion {
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url, max: 10 }) }),
  });
}

/**
 * Única forma de tocar datos de negocio. Fija la barbería solo durante esta transacción
 * y PostgreSQL oculta las demás. El contexto sale de la sesión, nunca de la petición.
 */
export function enBarberia<T>(
  db: Conexion,
  { barberiaId, usuarioId }: Contexto,
  accion: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.transaction().execute(async (tx) => {
    await sql`set local role app_barberia`.execute(tx);
    await sql`select set_config('app.barberia_id', ${barberiaId}, true),
                     set_config('app.usuario_id', ${usuarioId ?? ''}, true)`.execute(tx);
    return accion(tx);
  });
}

/** Para cuentas, sesiones y códigos. No puede leer citas, clientes ni dinero. */
export function enAcceso<T>(db: Conexion, accion: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction().execute(async (tx) => {
    await sql`set local role app_auth`.execute(tx);
    return accion(tx);
  });
}

/**
 * Un paso de acceso dentro de una transacción de enBarberia. Solo para aceptar una invitación:
 * la cuenta y su entrada a la barbería se crean juntas o no se crean.
 */
export async function pasoDeAcceso<T>(tx: Tx, accion: () => Promise<T>): Promise<T> {
  await sql`set local role app_auth`.execute(tx);
  const resultado = await accion();
  await sql`set local role app_barberia`.execute(tx);
  return resultado;
}
