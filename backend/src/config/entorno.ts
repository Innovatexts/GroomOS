import { z } from 'zod';

const esquema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().positive().default(3001),
});

export type Entorno = z.infer<typeof esquema>;

/** Detiene el arranque si falta una variable. El mensaje nombra la variable, nunca su valor. */
export function leerEntorno(variables: NodeJS.ProcessEnv = process.env): Entorno {
  const resultado = esquema.safeParse(variables);
  if (!resultado.success) {
    const nombres = resultado.error.issues.map((problema) => problema.path.join('.'));
    throw new Error(`Variables de entorno ausentes o no válidas: ${nombres.join(', ')}`);
  }
  return resultado.data;
}
