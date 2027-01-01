import { sembrarEjemplo } from './ejemplo.ts';
import { recrearBase } from './migraciones.ts';

// Servidor para las pruebas en navegador, con una base propia y recién creada.
const urls = await recrearBase('barberia_e2e');
// Un juego de cuentas por tamaño de pantalla: las pruebas corren a la vez y cambian contraseñas.
await sembrarEjemplo(urls.dueno, 'celular.test');
await sembrarEjemplo(urls.dueno, 'computador.test');
process.env.DATABASE_URL = urls.app;
await import('../src/servidor.ts');
