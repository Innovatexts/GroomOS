import pg from 'pg';
import { exigir, migrar } from '../scripts/migraciones.ts';
import { BASE_DE_PRUEBAS, urlApp, urlDueno } from './urls.ts';

export default async function preparar() {
  const cliente = new pg.Client({ connectionString: exigir('DATABASE_URL_MIGRACIONES') });
  await cliente.connect();
  await cliente.query(`DROP DATABASE IF EXISTS ${BASE_DE_PRUEBAS} WITH (FORCE)`);
  await cliente.query(`CREATE DATABASE ${BASE_DE_PRUEBAS}`);
  await cliente.end();
  await migrar(urlDueno(), urlApp());
}
