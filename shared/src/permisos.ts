import type { Rol } from './roles.ts';

/** Única tabla de permisos. El servidor la hace cumplir; el frontend solo decide qué mostrar. */
export const PERMISOS = {
  'barberia.ver': ['dueno', 'recepcion', 'barbero'],
  'barberia.editar': ['dueno'],
  'servicios.ver': ['dueno', 'recepcion', 'barbero'],
  'servicios.editar': ['dueno'],
  'personal.ver': ['dueno', 'recepcion', 'barbero'],
  'personal.editar': ['dueno'],
} as const satisfies Record<string, readonly Rol[]>;

export type Permiso = keyof typeof PERMISOS;

export function puede(roles: readonly Rol[], permiso: Permiso): boolean {
  const permitidos: readonly Rol[] = PERMISOS[permiso];
  return roles.some((rol) => permitidos.includes(rol));
}
