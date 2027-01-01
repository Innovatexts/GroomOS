import { puede, type Permiso, type SesionActual } from '@barberia/shared';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';

const API_URL = process.env.API_URL ?? 'http://localhost:3001';

/** Consulta al servidor en nombre de quien visita la página. null: no ha ingresado. */
async function consultar<T>(ruta: string): Promise<T | null> {
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  const respuesta = await fetch(`${API_URL}${ruta}`, { headers: { cookie }, cache: 'no-store' });
  if (respuesta.status === 401) return null;
  if (!respuesta.ok) throw new Error(`GET ${ruta} respondió ${respuesta.status}`);
  return (await respuesta.json()) as T;
}

/** Quién está usando la página, según el servidor. Se consulta una vez por visita. */
export const leerSesion = cache(() => consultar<SesionActual>('/sesion'));

export async function exigirSesion(): Promise<SesionActual> {
  return (await leerSesion()) ?? redirect('/ingresar');
}

/**
 * Datos para una pantalla que pide un permiso. Esto solo decide qué mostrar: el servidor
 * vuelve a revisar el permiso en cada petición.
 */
export async function leerConPermiso<T>(permiso: Permiso, ruta: string): Promise<T> {
  const { barberia, roles } = await exigirSesion();
  if (!barberia) redirect('/elegir-barberia');
  if (!puede(roles, permiso)) notFound();
  return (await consultar<T>(ruta)) ?? redirect('/ingresar');
}
