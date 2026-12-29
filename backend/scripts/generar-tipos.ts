import { spawnSync } from 'node:child_process';
import { exigir } from './migraciones.ts';

// Con --verificar solo comprueba que los tipos correspondan a la base (se usa en CI).
const argumentos = ['--out-file', 'src/shared/db.tipos.ts', '--exclude-pattern', 'pgmigrations'];
if (process.argv.includes('--verificar')) argumentos.push('--verify');

const { status } = spawnSync(
  process.execPath,
  ['../node_modules/kysely-codegen/dist/cli/bin.js', '--dialect', 'postgres', ...argumentos],
  { stdio: 'inherit', env: { ...process.env, DATABASE_URL: exigir('DATABASE_URL_MIGRACIONES') } },
);
process.exit(status ?? 1);
