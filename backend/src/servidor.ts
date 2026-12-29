import { crearApp } from './app.ts';
import { leerEntorno } from './config/entorno.ts';
import { crearConexion } from './shared/db.ts';

const entorno = leerEntorno();
const db = crearConexion(entorno.DATABASE_URL);
const app = await crearApp(db, { logger: true });

for (const senal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(senal, () => {
    void app.close().then(() => db.destroy());
  });
}

await app.listen({ port: entorno.PORT, host: '0.0.0.0' });
