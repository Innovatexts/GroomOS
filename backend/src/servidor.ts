import { crearApp } from './app.ts';
import { leerEntorno } from './config/entorno.ts';
import { crearCorreo } from './shared/correo.ts';
import { crearConexion } from './shared/db.ts';

const entorno = leerEntorno();
const db = crearConexion(entorno.DATABASE_URL);
const app = await crearApp(
  {
    db,
    enviarCorreo: crearCorreo(entorno.SMTP_URL, entorno.CORREO_REMITENTE),
    appUrl: entorno.APP_URL.replace(/\/$/, ''),
  },
  { logger: true, trustProxy: entorno.PROXIES_CONFIABLES },
);

for (const senal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(senal, () => {
    void app.close().then(() => db.destroy());
  });
}

await app.listen({ port: entorno.PORT, host: '0.0.0.0' });
