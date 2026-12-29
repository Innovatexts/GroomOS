import helmet from '@fastify/helmet';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { sql } from 'kysely';
import type { Conexion } from './shared/db.ts';

export async function crearApp(
  db: Conexion,
  opciones: FastifyServerOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify(opciones);
  await app.register(helmet);

  app.get('/salud', async (_peticion, respuesta) => {
    try {
      await sql`select 1`.execute(db);
      return { estado: 'ok' };
    } catch (error) {
      app.log.error(error);
      return respuesta.code(503).send({ estado: 'sin_base_de_datos' });
    }
  });

  return app;
}
