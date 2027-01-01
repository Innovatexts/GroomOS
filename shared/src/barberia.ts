import { z } from 'zod';
import {
  correo,
  correoOpcional,
  obligatorio,
  opcional,
  telefonoOpcional,
  texto,
} from './campos.ts';

/** Lo que pregunta el comando que registra una barbería. */
export const esquemaCrearBarberia = z.object({
  nombre: obligatorio(100),
  slug: texto()
    .trim()
    .regex(
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      'Usa solo minúsculas sin tilde, números y guiones, por ejemplo la-novena.',
    )
    .max(60, 'Usa máximo 60 caracteres.'),
  ciudad: obligatorio(100),
  dueno: obligatorio(100),
  correo,
});

/** Lo que el dueño puede editar. La dirección web y la moneda no se cambian desde la aplicación. */
export const esquemaBarberia = z.object({
  nombre: obligatorio(100),
  nit: texto()
    .trim()
    // Se escribe de muchas formas: 900.123.456-7, 900 123 456 - 7.
    .transform((valor) => valor.replace(/[.\s]/g, ''))
    .pipe(
      z.string().regex(/^(\d{6,10}(-\d)?)?$/, 'Escribe solo el número, por ejemplo 900123456-7.'),
    )
    .transform((valor) => valor || null),
  telefono: telefonoOpcional,
  correo: correoOpcional,
  ciudad: obligatorio(100),
  direccion: opcional(200),
});

/** Lo que responde GET /barberia. La ciudad puede faltar si nunca se ha editado. */
export type DatosBarberia = Omit<z.output<typeof esquemaBarberia>, 'ciudad'> & {
  ciudad: string | null;
};
