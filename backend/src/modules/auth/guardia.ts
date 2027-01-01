import cookie from '@fastify/cookie';
import { puede, type Permiso } from '@barberia/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Conexion, Contexto } from '../../shared/db.ts';
import { ErrorApp } from '../../shared/errores.ts';
import {
  abrirSesion,
  buscarSesion,
  cerrarSesion,
  DIAS_MAXIMOS,
  type SesionActiva,
} from './sesiones.ts';

/** Quién puede usar una ruta: cualquiera, quien ingresó, o quien tenga un permiso en su barbería. */
export type Acceso = 'publico' | 'sesion' | Permiso;

declare module 'fastify' {
  interface FastifyContextConfig {
    acceso?: Acceso;
  }
  interface FastifyRequest {
    sesion: SesionActiva | null;
  }
  interface FastifyInstance {
    rutas: { ruta: string; acceso: Acceso }[];
    nombreCookie: string;
  }
}

const SOLO_LECTURA = ['GET', 'HEAD', 'OPTIONS'];

/** Revisa cada petición antes de llegar a su ruta. Se registra antes que las rutas. */
export async function registrarGuardia(app: FastifyInstance, db: Conexion, appUrl: string) {
  const origenPropio = new URL(appUrl).origin;
  const segura = appUrl.startsWith('https:');
  await app.register(cookie);
  app.decorateRequest('sesion', null);
  app.decorate('rutas', []);
  // "__Host-" hace que el navegador exija https y que ningún subdominio pueda reemplazarla.
  app.decorate('nombreCookie', segura ? '__Host-sesion' : 'sesion');

  app.addHook('onRoute', ({ method, url, config }) => {
    if (!config?.acceso) {
      throw new Error(`La ruta ${String(method)} ${url} no declara quién puede usarla`);
    }
    if (method !== 'HEAD')
      app.rutas.push({ ruta: `${String(method)} ${url}`, acceso: config.acceso });
  });

  app.addHook('onRequest', async (peticion, respuesta) => {
    respuesta.header('cache-control', 'no-store');
    if (!SOLO_LECTURA.includes(peticion.method) && peticion.headers.origin !== origenPropio) {
      throw new ErrorApp(403, 'La petición no viene de esta aplicación.');
    }
    const { acceso } = peticion.routeOptions.config;
    if (!acceso || acceso === 'publico') return; // sin acceso: la ruta no existe y responde 404

    const token = peticion.cookies[app.nombreCookie];
    peticion.sesion = token ? await buscarSesion(db, token) : null;
    if (!peticion.sesion) throw new ErrorApp(401, 'Ingresa para continuar.');
    if (acceso === 'sesion') return;
    if (!peticion.sesion.barberiaId) throw new ErrorApp(409, 'Elige una barbería para continuar.');
    if (!puede(peticion.sesion.roles, acceso)) {
      throw new ErrorApp(403, 'Tu rol no permite hacer esto.');
    }
  });
}

export function exigirSesion({ sesion }: FastifyRequest): SesionActiva {
  if (!sesion) throw new Error('La ruta usa la sesión, pero no la exige');
  return sesion;
}

/** Sesión de una ruta con permiso: la guardia ya comprobó que hay barbería activa. */
export function exigirBarberia(peticion: FastifyRequest): Contexto {
  const { barberiaId, usuarioId } = exigirSesion(peticion);
  if (!barberiaId) throw new Error('La ruta usa la barbería, pero no exige un permiso');
  return { barberiaId, usuarioId };
}

/** Abre una sesión nueva y cierra la que tuviera ese navegador. */
export async function iniciarSesion(
  db: Conexion,
  peticion: FastifyRequest,
  respuesta: FastifyReply,
  usuarioId: string,
  barberiaId?: string,
) {
  const { nombreCookie } = respuesta.server;
  const anterior = peticion.cookies[nombreCookie];
  if (anterior) await cerrarSesion(db, anterior);
  const origen = { ip: peticion.ip, agente: peticion.headers['user-agent'] };
  const token = await abrirSesion(db, usuarioId, origen, barberiaId);
  respuesta.setCookie(nombreCookie, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: nombreCookie.startsWith('__Host-'),
    maxAge: DIAS_MAXIMOS * 24 * 60 * 60, // el servidor decide si sigue vigente
  });
}

export function quitarCookie(respuesta: FastifyReply) {
  const { nombreCookie } = respuesta.server;
  respuesta.clearCookie(nombreCookie, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: nombreCookie.startsWith('__Host-'),
  });
}
