import { esquemaBarberia } from '@barberia/shared';
import type { FastifyInstance } from 'fastify';
import type { Conexion } from '../../shared/db.ts';
import { validar } from '../../shared/errores.ts';
import { exigirBarberia } from '../auth/guardia.ts';
import { consultarBarberia, editarBarberia } from './barberia.ts';

export function rutasBarberia(app: FastifyInstance, { db }: { db: Conexion }) {
  app.get('/barberia', { config: { acceso: 'barberia.ver' } }, (peticion) =>
    consultarBarberia(db, exigirBarberia(peticion)),
  );

  app.patch('/barberia', { config: { acceso: 'barberia.editar' } }, async (peticion, respuesta) => {
    const datos = validar(esquemaBarberia, peticion.body);
    await editarBarberia(db, exigirBarberia(peticion), datos, peticion.ip);
    return respuesta.code(204).send();
  });
}
