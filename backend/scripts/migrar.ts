import { exigir, migrar } from './migraciones.ts';

const aplicadas = await migrar(exigir('DATABASE_URL_MIGRACIONES'), exigir('DATABASE_URL'));
console.log(
  aplicadas.length ? `Aplicadas: ${aplicadas.join(', ')}` : 'No hay migraciones pendientes',
);
