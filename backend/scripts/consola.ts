import { erroresPorCampo } from '@barberia/shared';
import { createInterface } from 'node:readline';
import type { z } from 'zod';
import { leerEntorno } from '../src/config/entorno.ts';
import { crearCorreo } from '../src/shared/correo.ts';
import { ErrorApp } from '../src/shared/errores.ts';

/** Lo que necesita un comando para enviar correos con enlaces. */
export function prepararEnvio() {
  const { APP_URL, SMTP_URL, CORREO_REMITENTE, DATABASE_URL } = leerEntorno();
  return {
    appUrl: APP_URL.replace(/\/$/, ''),
    enviarCorreo: crearCorreo(SMTP_URL, CORREO_REMITENTE),
    urlApp: DATABASE_URL,
  };
}

export function abrirConsola() {
  const consola = createInterface({ input: process.stdin });
  const lineas = consola[Symbol.asyncIterator]();

  async function preguntar(pregunta: string): Promise<string> {
    process.stdout.write(pregunta);
    const { value, done } = await lineas.next();
    if (done) throw new ErrorApp(400, 'Se canceló.');
    return value;
  }

  /** Repite cada pregunta hasta que la respuesta sirva. */
  async function completar<T extends z.ZodObject>(
    esquema: T,
    preguntas: Record<keyof z.output<T> & string, string>,
    respuestas: Record<string, string> = {},
  ) {
    for (;;) {
      const resultado = esquema.safeParse(respuestas);
      if (resultado.success) return resultado.data;
      const [campo, error] = Object.entries(erroresPorCampo(resultado.error))[0]!;
      if (campo in respuestas) console.log(`  ${error}`);
      respuestas[campo] = await preguntar(preguntas[campo as keyof typeof preguntas]);
    }
  }

  return { preguntar, completar, cerrar: () => consola.close() };
}

/** Un error esperado se muestra como mensaje; uno inesperado, completo. */
export async function ejecutar(comando: () => Promise<void>) {
  try {
    await comando();
  } catch (error) {
    if (error instanceof ErrorApp) {
      console.error([error.message, ...Object.values(error.campos ?? {})].join(' '));
    } else {
      console.error('No se hizo ningún cambio:', error);
    }
    process.exitCode = 1;
  }
}
