import { CLAVE_EJEMPLO, sembrarEjemplo } from './ejemplo.ts';
import { exigir } from './migraciones.ts';

const correos = await sembrarEjemplo(exigir('DATABASE_URL_MIGRACIONES'), 'ejemplo.test');
console.log(`Cuentas de ejemplo, todas con la contraseña ${CLAVE_EJEMPLO}:\n${correos.join('\n')}`);
