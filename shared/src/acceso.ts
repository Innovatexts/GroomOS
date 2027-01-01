import { z } from 'zod';
import type { Rol } from './roles.ts';

const texto = () => z.string({ error: 'Completa este campo.' });
const obligatorio = () =>
  texto()
    .trim()
    .min(1, 'Completa este campo.')
    // PostgreSQL no guarda el carácter nulo, y los demás no se ven.
    .regex(/^\P{Cc}*$/u, 'Quita los caracteres invisibles.');

const correo = texto()
  .trim()
  .toLowerCase()
  .pipe(z.email('Escribe un correo válido.').max(254, 'Escribe un correo válido.'));
const contrasenaNueva = texto()
  .min(10, 'Usa al menos 10 caracteres.')
  .max(200, 'Usa máximo 200 caracteres.');
const contrasenaActual = texto().min(1, 'Completa este campo.').max(200, 'No es correcta.');

export const esquemaIngresar = z.object({ correo, contrasena: contrasenaActual });
export const esquemaOlvido = z.object({ correo });
export const esquemaRestablecer = z.object({
  token: z.string().min(1),
  contrasena: contrasenaNueva,
});
export const esquemaCambiarContrasena = z.object({
  actual: contrasenaActual,
  contrasena: contrasenaNueva,
});
export const esquemaCuenta = z.object({
  nombre: obligatorio().max(100, 'Usa máximo 100 caracteres.'),
  telefono: texto()
    .trim()
    .regex(/^(\+?[0-9 ]{7,20})?$/, 'Escribe solo números, por ejemplo 300 555 0142.')
    .transform((valor) => valor || null),
});
export const esquemaElegirBarberia = z.object({ barberiaId: z.uuid() });

/** Lo que responde GET /sesion. */
export interface SesionActual {
  usuario: { nombre: string; correo: string; telefono: string | null };
  /** Barbería activa, o null si la persona aún no elige. */
  barberia: { id: string; nombre: string } | null;
  roles: Rol[];
  barberias: { id: string; nombre: string }[];
}

/** Forma de todos los errores del servidor. "campos" señala qué corregir en un formulario. */
export interface ErrorRespuesta {
  mensaje: string;
  campos?: Record<string, string>;
}

/** Primer error de cada campo, listo para mostrar junto a él. */
export function erroresPorCampo(error: z.ZodError): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const { path, message } of error.issues) campos[path.join('.')] ??= message;
  return campos;
}
