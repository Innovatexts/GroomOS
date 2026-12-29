import { erroresPorCampo, type ErrorRespuesta } from '@barberia/shared';
import type { z } from 'zod';

/** Error esperado: su mensaje se le muestra a la persona. */
export class ErrorApp extends Error {
  readonly estado: number;
  readonly campos: Record<string, string> | undefined;

  constructor(estado: number, mensaje: string, campos?: Record<string, string>) {
    super(mensaje);
    this.estado = estado;
    this.campos = campos;
  }

  respuesta(): ErrorRespuesta {
    return this.campos ? { mensaje: this.message, campos: this.campos } : { mensaje: this.message };
  }
}

export function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.output<T> {
  const resultado = esquema.safeParse(datos);
  if (resultado.success) return resultado.data;
  throw new ErrorApp(422, 'Revisa los datos marcados.', erroresPorCampo(resultado.error));
}
