export const ROLES = ['dueno', 'barbero', 'recepcion', 'cliente'] as const;

export type Rol = (typeof ROLES)[number];
