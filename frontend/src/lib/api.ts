import type { ErrorRespuesta } from '@barberia/shared';

/** El servidor rechazó la petición, o no se pudo llegar a él. */
export class ErrorApi extends Error {
  readonly campos: Record<string, string>;

  constructor({ mensaje, campos = {} }: ErrorRespuesta) {
    super(mensaje);
    this.campos = campos;
  }
}

export async function enviar(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  ruta: string,
  datos?: object,
): Promise<void> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method,
      ...(datos && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(datos),
      }),
    });
  } catch {
    throw new ErrorApi({ mensaje: 'No hay conexión. Revisa tu internet e inténtalo de nuevo.' });
  }
  if (respuesta.ok) return;
  const error = (await respuesta.json().catch(() => null)) as ErrorRespuesta | null;
  throw new ErrorApi(
    error?.mensaje ? error : { mensaje: 'El servidor no responde. Inténtalo en un momento.' },
  );
}

/** Cambia de página cargándola de nuevo: no queda en memoria nada de la sesión anterior. */
export function irA(ruta: string) {
  window.location.assign(ruta);
}
