import type { SesionActual } from '@barberia/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

const API_URL = process.env.API_URL ?? 'http://localhost:3001';

/** Quién está usando la página, según el servidor. Se consulta una vez por visita. */
export const leerSesion = cache(async (): Promise<SesionActual | null> => {
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  const respuesta = await fetch(`${API_URL}/sesion`, { headers: { cookie }, cache: 'no-store' });
  if (respuesta.status === 401) return null;
  if (!respuesta.ok) throw new Error(`GET /sesion respondió ${respuesta.status}`);
  return (await respuesta.json()) as SesionActual;
});

export async function exigirSesion(): Promise<SesionActual> {
  return (await leerSesion()) ?? redirect('/ingresar');
}
