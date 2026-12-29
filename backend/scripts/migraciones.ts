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
