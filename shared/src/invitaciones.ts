import { z } from 'zod';
import { contrasenaActual, contrasenaNueva, obligatorio } from './campos.ts';
import type { Rol } from './roles.ts';

export const esquemaConsultarInvitacion = z.object({ token: z.string().min(1).max(100) });
/** Quien ya tiene cuenta ingresa con su contraseña de siempre. */
export const esquemaAceptarConCuenta = z.object({ contrasena: contrasenaActual });
export const esquemaAceptarSinCuenta = z.object({
  nombre: obligatorio(100),
  contrasena: contrasenaNueva,
});

/** Lo que responde POST /invitaciones/consultar. */
export interface Invitacion {
  barberia: string;
  roles: Rol[];
  correo: string;
  tieneCuenta: boolean;
}
