import { z } from 'zod';
import {
  contrasenaActual,
  contrasenaNueva,
  correo,
  obligatorio,
  telefonoOpcional,
} from './campos.ts';
import type { Rol } from './roles.ts';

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
  nombre: obligatorio(100),
  telefono: telefonoOpcional,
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
