import { esquemaConsultarInvitacion } from '@barberia/shared';
import type { FastifyInstance } from 'fastify';
import type { Conexion } from '../../shared/db.ts';
import { validar } from '../../shared/errores.ts';
import { iniciarSesion } from '../auth/guardia.ts';
import { aceptarInvitacion, consultarInvitacion } from './invitaciones.ts';

export function rutasInvitaciones(app: FastifyInstance, { db }: { db: Conexion }) {
  const publico = { config: { acceso: 'publico' } } as const;

  // POST y no GET: así el código del enlace no queda en los registros.
  app.post('/invitaciones/consultar', publico, (peticion) => {
    const { token } = validar(esquemaConsultarInvitacion, peticion.body);
    return consultarInvitacion(db, token);
  });

  app.post('/invitaciones/aceptar', publico, async (peticion, respuesta) => {
    const { token } = validar(esquemaConsultarInvitacion, peticion.body);
    const { usuarioId, barberiaId } = await aceptarInvitacion(
      db,
      token,
      peticion.body,
      peticion.ip,
    );
    await iniciarSesion(db, peticion, respuesta, usuarioId, barberiaId);
    return respuesta.code(204).send();
  });
}
