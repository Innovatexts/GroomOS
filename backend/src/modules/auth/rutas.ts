import {
  esquemaCambiarContrasena,
  esquemaCuenta,
  esquemaElegirBarberia,
  esquemaIngresar,
  esquemaOlvido,
  esquemaRestablecer,
} from '@barberia/shared';
import type { FastifyInstance } from 'fastify';
import type { EnviarCorreo } from '../../shared/correo.ts';
import { enAcceso, type Conexion } from '../../shared/db.ts';
import { validar } from '../../shared/errores.ts';
import {
  cambiarContrasena,
  comprobarIngreso,
  enviarEnlaceContrasena,
  restablecerContrasena,
} from './cuentas.ts';
import { exigirSesion, ponerCookie, quitarCookie } from './guardia.ts';
import { abrirSesion, cerrarSesion, cerrarSesiones, elegirBarberia } from './sesiones.ts';

export function rutasAcceso(
  app: FastifyInstance,
  { db, enviarCorreo, appUrl }: { db: Conexion; enviarCorreo: EnviarCorreo; appUrl: string },
) {
  const publico = { config: { acceso: 'publico' } } as const;
  const conSesion = { config: { acceso: 'sesion' } } as const;

  // Envíos en curso: se terminan antes de apagar el servidor.
  const envios = new Set<Promise<void>>();
  app.addHook('onClose', async () => {
    await Promise.all(envios);
  });

  app.post('/sesion', publico, async (peticion, respuesta) => {
    const datos = validar(esquemaIngresar, peticion.body);
    const usuarioId = await comprobarIngreso(db, datos, peticion.ip);
    const anterior = peticion.cookies[app.nombreCookie];
    if (anterior) await cerrarSesion(db, anterior);
    const agente = peticion.headers['user-agent'];
    ponerCookie(respuesta, await abrirSesion(db, usuarioId, { ip: peticion.ip, agente }));
    return respuesta.code(204).send();
  });

  app.get('/sesion', conSesion, (peticion) => Promise.resolve(exigirSesion(peticion).actual));

  app.put('/sesion/barberia', conSesion, async (peticion, respuesta) => {
    const { barberiaId } = validar(esquemaElegirBarberia, peticion.body);
    await elegirBarberia(db, exigirSesion(peticion), barberiaId);
    return respuesta.code(204).send();
  });

  app.delete('/sesion', conSesion, async (peticion, respuesta) => {
    await cerrarSesion(db, peticion.cookies[app.nombreCookie]!);
    quitarCookie(respuesta);
    return respuesta.code(204).send();
  });

  app.delete('/sesiones', conSesion, async (peticion, respuesta) => {
    const { usuarioId } = exigirSesion(peticion);
    await enAcceso(db, (tx) => cerrarSesiones(tx, usuarioId));
    quitarCookie(respuesta);
    return respuesta.code(204).send();
  });

  app.post('/contrasena/olvido', publico, async (peticion, respuesta) => {
    const { correo } = validar(esquemaOlvido, peticion.body);
    // Responde sin esperar el envío: si no, la demora revelaría qué correos tienen cuenta.
    const envio = enviarEnlaceContrasena(db, enviarCorreo, appUrl, correo)
      .catch((error: unknown) => peticion.log.error(error, 'No se pudo enviar el enlace'))
      .finally(() => envios.delete(envio));
    envios.add(envio);
    return respuesta.code(202).send();
  });

  app.post('/contrasena/restablecer', publico, async (peticion, respuesta) => {
    const datos = validar(esquemaRestablecer, peticion.body);
    await restablecerContrasena(db, datos);
    quitarCookie(respuesta);
    return respuesta.code(204).send();
  });

  app.patch('/cuenta', conSesion, async (peticion, respuesta) => {
    const datos = validar(esquemaCuenta, peticion.body);
    const { usuarioId } = exigirSesion(peticion);
    await enAcceso(db, (tx) =>
      tx.updateTable('usuarios').set(datos).where('id', '=', usuarioId).execute(),
    );
    return respuesta.code(204).send();
  });

  app.put('/cuenta/contrasena', conSesion, async (peticion, respuesta) => {
    const datos = validar(esquemaCambiarContrasena, peticion.body);
    await cambiarContrasena(db, exigirSesion(peticion), datos, peticion.ip);
    return respuesta.code(204).send();
  });
}
