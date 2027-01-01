import type { ErrorRespuesta } from '@barberia/shared';

/** El servidor rechazó la petición, o no se pudo llegar a él. */
export class ErrorApi extends Error {
  readonly campos: Record<string, string>;
  /** Código HTTP, o 0 si no se pudo llegar al servidor. */
  readonly estado: number;

  constructor({ mensaje, campos = {} }: ErrorRespuesta, estado = 0) {
    super(mensaje);
    this.campos = campos;
    this.estado = estado;
  }
}

/** Hace un cambio en el servidor. T es lo que responde, en las rutas que responden algo. */
export async function enviar<T = void>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  ruta: string,
  datos?: object,
): Promise<T> {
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
  if (respuesta.ok) {
    const conDatos = respuesta.headers.get('content-type')?.includes('json');
    return (conDatos ? await respuesta.json() : undefined) as T;
  }
  const error = (await respuesta.json().catch(() => null)) as ErrorRespuesta | null;
  throw new ErrorApi(
    error?.mensaje ? error : { mensaje: 'El servidor no responde. Inténtalo en un momento.' },
    respuesta.status,
  );
}

/** Cambia de página cargándola de nuevo: no queda en memoria nada de la sesión anterior. */
export function irA(ruta: string) {
  window.location.assign(ruta);
}
