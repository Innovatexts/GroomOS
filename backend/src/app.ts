import helmet from '@fastify/helmet';
import type { ErrorRespuesta } from '@barberia/shared';
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';
import { sql } from 'kysely';
import { registrarGuardia } from './modules/auth/guardia.ts';
import { rutasAcceso } from './modules/auth/rutas.ts';
import { rutasBarberia } from './modules/barberia/rutas.ts';
import { rutasInvitaciones } from './modules/invitaciones/rutas.ts';
import type { EnviarCorreo } from './shared/correo.ts';
import type { Conexion } from './shared/db.ts';
import { ErrorApp } from './shared/errores.ts';

export interface Dependencias {
  db: Conexion;
  enviarCorreo: EnviarCorreo;
  /** Dirección pública del frontend: origen permitido y base de los enlaces. */
  appUrl: string;
}

export async function crearApp(
  dependencias: Dependencias,
  opciones: FastifyServerOptions = {},
): Promise<FastifyInstance> {
  const { db, appUrl } = dependencias;
  const app = Fastify(opciones);

  app.setErrorHandler((error: FastifyError | ErrorApp, peticion, respuesta) => {
    if (error instanceof ErrorApp) return respuesta.code(error.estado).send(error.respuesta());
    if (error.statusCode && error.statusCode < 500) {
      const cuerpo: ErrorRespuesta = { mensaje: 'La petición no es válida.' };
      return respuesta.code(error.statusCode).send(cuerpo);
    }
    peticion.log.error(error);
    const cuerpo: ErrorRespuesta = { mensaje: 'Algo falló de nuestro lado. Inténtalo de nuevo.' };
    return respuesta.code(500).send(cuerpo);
  });
  app.setNotFoundHandler((_peticion, respuesta) => {
    const cuerpo: ErrorRespuesta = { mensaje: 'No encontrado.' };
    return respuesta.code(404).send(cuerpo);
  });

  await app.register(helmet);
  await registrarGuardia(app, db, appUrl);

  app.get('/salud', { config: { acceso: 'publico' } }, async (_peticion, respuesta) => {
    try {
      await sql`select 1`.execute(db);
      return { estado: 'ok' };
    } catch (error) {
      app.log.error(error);
      return respuesta.code(503).send({ estado: 'sin_base_de_datos' });
    }
  });
  rutasAcceso(app, dependencias);
  rutasInvitaciones(app, dependencias);
  rutasBarberia(app, dependencias);

  return app;
}
