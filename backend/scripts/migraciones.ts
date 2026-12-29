import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import pg from 'pg';

export function exigir(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}`);
  return valor;
}

/** Aplica las migraciones pendientes y deja a app_login con la contraseña de su propia URL. */
export async function migrar(urlDueno: string, urlApp: string): Promise<string[]> {
  const cliente = new pg.Client({ connectionString: urlDueno });
  await cliente.connect();
  try {
    const aplicadas = await runner({
      dbClient: cliente,
      dir: fileURLToPath(new URL('../migrations', import.meta.url)),
      direction: 'up',
      migrationsTable: 'pgmigrations',
      log: () => {},
    });
    const contrasena = decodeURIComponent(new URL(urlApp).password);
    await cliente.query(`ALTER ROLE app_login PASSWORD ${cliente.escapeLiteral(contrasena)}`);
    return aplicadas.map((migracion) => migracion.name);
  } finally {
    await cliente.end();
  }
}

// Bases que las pruebas borran y recrean. Nunca debe estar aquí una base con datos reales.
const DESECHABLES = ['barberia_pruebas', 'barberia_e2e'] as const;
export type BaseDesechable = (typeof DESECHABLES)[number];

/** Las direcciones de siempre, pero apuntando a una base desechable. */
export function urlsDe(base: BaseDesechable) {
  const cambiar = (variable: string) => {
    const url = new URL(exigir(variable));
    url.pathname = `/${base}`;
    return url.href;
  };
  return { dueno: cambiar('DATABASE_URL_MIGRACIONES'), app: cambiar('DATABASE_URL') };
}

export async function recrearBase(base: BaseDesechable) {
  if (!DESECHABLES.includes(base)) throw new Error(`${String(base)} no es una base de pruebas`);
  const cliente = new pg.Client({ connectionString: exigir('DATABASE_URL_MIGRACIONES') });
  await cliente.connect();
  await cliente.query(`DROP DATABASE IF EXISTS ${base} WITH (FORCE)`);
  await cliente.query(`CREATE DATABASE ${base}`);
  await cliente.end();
  const urls = urlsDe(base);
  await migrar(urls.dueno, urls.app);
  return urls;
}
