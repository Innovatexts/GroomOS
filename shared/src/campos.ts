import { z } from 'zod';

// Piezas que comparten los formularios.
export const texto = () => z.string({ error: 'Completa este campo.' });

// PostgreSQL no guarda el carácter nulo, y los demás no se ven.
const visible = (maximo: number) =>
  texto()
    .trim()
    .max(maximo, `Usa máximo ${maximo} caracteres.`)
    .regex(/^\P{Cc}*$/u, 'Quita los caracteres invisibles.');

export const obligatorio = (maximo: number) => visible(maximo).min(1, 'Completa este campo.');

const vacioEsNull = (valor: string) => valor || null;
export const opcional = (maximo: number) => visible(maximo).transform(vacioEsNull);

const ERROR_CORREO = 'Escribe un correo válido.';
const formatoCorreo = z.email(ERROR_CORREO).max(254, ERROR_CORREO);
const enMinusculas = texto().trim().toLowerCase();
export const correo = enMinusculas.pipe(formatoCorreo);
export const correoOpcional = enMinusculas
  .pipe(z.union([z.literal(''), formatoCorreo], ERROR_CORREO))
  .transform(vacioEsNull);

export const telefonoOpcional = texto()
  .trim()
  .regex(/^(\+?[0-9 ]{7,20})?$/, 'Escribe solo números, por ejemplo 300 555 0142.')
  .transform(vacioEsNull);

export const contrasenaNueva = texto()
  .min(10, 'Usa al menos 10 caracteres.')
  .max(200, 'Usa máximo 200 caracteres.');
export const contrasenaActual = texto().min(1, 'Completa este campo.').max(200, 'No es correcta.');
