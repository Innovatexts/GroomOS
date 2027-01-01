import type { Rol } from '@barberia/shared';
import { randomInt, randomUUID } from 'node:crypto';
import type { InjectOptions } from 'fastify';
import { onTestFinished } from 'vitest';
import { crearApp, type Dependencias } from '../src/app.ts';
import { crearBarberia } from '../src/modules/barberia/registro.ts';
import { cifrarContrasena } from '../src/modules/auth/secretos.ts';
import type { EnviarCorreo, Mensaje } from '../src/shared/correo.ts';
import { admin, db } from './datos.ts';

export const APP_URL = 'http://localhost:3000';
export const CLAVE = 'una clave de prueba';
const hashDeClave = cifrarContrasena(CLAVE);

export const ipNueva = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

/** Servidor completo, con un buzón en memoria. Lo mismo que en producción salvo el envío. */
export async function iniciar(cambios: Partial<Dependencias> = {}) {
  const correos: Mensaje[] = [];
  const app = await crearApp(
    {
      db,
      appUrl: APP_URL,
      enviarCorreo: (mensaje) => {
        correos.push(mensaje);
        return Promise.resolve();
      },
      ...cambios,
    },
    { trustProxy: 'loopback' },
  );
  onTestFinished(() => app.close());

  /** Un navegador en un lugar propio: guarda su cookie y envía el origen correcto. */
  function navegador(ip = ipNueva()) {
    const cliente = {
      ip,
      cookie: '',
      async pedir(method: InjectOptions['method'], url: string, payload?: object) {
        const respuesta = await app.inject({
          method,
          url,
          ...(payload && { payload }),
          headers: { origin: APP_URL, 'x-forwarded-for': ip, cookie: cliente.cookie },
        });
        const puesta = respuesta.cookies[0];
        if (puesta) cliente.cookie = puesta.value ? `${puesta.name}=${puesta.value}` : '';
        return respuesta;
      },
      ingresar: (correo: string, contrasena = CLAVE) =>
        cliente.pedir('POST', '/sesion', { correo, contrasena }),
    };
    return cliente;
  }
  return { app, correos, navegador };
}

export const codigoDelCorreo = ({ texto }: Mensaje) => /#([\w-]+)$/m.exec(texto)![1]!;

/** Persona con una barbería propia por cada lista de roles. */
export async function sembrarPersona(...rolesPorBarberia: Rol[][]) {
  const id = randomUUID();
  const correo = `${id}@ejemplo.co`;
  await admin
    .insertInto('usuarios')
    .values({ id, correo, nombre: 'Ana', contrasena_hash: await hashDeClave })
    .execute();
  const barberias: string[] = [];
  for (const [i, roles] of rolesPorBarberia.entries()) {
    const barberia_id = randomUUID();
    await admin
      .insertInto('barberias')
      .values({ id: barberia_id, slug: barberia_id, nombre: `Barbería ${i + 1}` })
      .execute();
    await admin.insertInto('sedes').values({ barberia_id, nombre: 'Principal' }).execute();
    for (const rol of roles) {
      await admin
        .insertInto('roles_usuario')
        .values({ barberia_id, usuario_id: id, rol })
        .execute();
    }
    barberias.push(barberia_id);
  }
  return { id, correo, barberias };
}

/** Barbería registrada por el equipo, con la invitación de su dueño sin aceptar. */
export async function registrarBarberia(
  correo = `${randomUUID()}@ejemplo.co`,
  enviarCorreo?: EnviarCorreo,
) {
  const correos: Mensaje[] = [];
  const slug = randomUUID();
  const nombre = 'Barbería Nueva';
  const guardar = (mensaje: Mensaje) => Promise.resolve(void correos.push(mensaje));
  const id = await crearBarberia(
    admin,
    { appUrl: APP_URL, enviarCorreo: enviarCorreo ?? guardar },
    { nombre, slug, ciudad: 'Medellín', dueno: 'Camila', correo },
  );
  return { id, slug, correo, mensaje: correos[0]!, token: codigoDelCorreo(correos[0]!) };
}
