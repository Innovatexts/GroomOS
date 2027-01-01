export const ROLES = ['dueno', 'barbero', 'recepcion', 'cliente'] as const;

export type Rol = (typeof ROLES)[number];

const NOMBRES: Record<Rol, string> = {
  dueno: 'dueño',
  barbero: 'barbero',
  recepcion: 'recepción',
  cliente: 'cliente',
};
const lista = new Intl.ListFormat('es-CO');

/** Por ejemplo: "dueño y barbero". Siempre en el mismo orden. */
export function nombrarRoles(roles: readonly Rol[]): string {
  return lista.format(ROLES.filter((rol) => roles.includes(rol)).map((rol) => NOMBRES[rol]));
}
