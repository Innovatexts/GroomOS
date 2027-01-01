import type { Tx } from './db.ts';

export interface Accion {
  /** Por ejemplo: servicio.cambiar_precio */
  accion: string;
  entidad: string;
  entidadId: string;
  antes?: object;
  despues?: object;
}

/**
 * Deja constancia de quién hizo qué. Va en la misma transacción que el cambio: o quedan
 * los dos o ninguno. La barbería y la persona las pone la base.
 */
export async function registrarAccion(
  tx: Tx,
  { barberiaId, ip }: { barberiaId: string; ip: string },
  { accion, entidad, entidadId, antes, despues }: Accion,
) {
  await tx
    .insertInto('auditoria')
    .values({
      barberia_id: barberiaId,
      ip,
      accion,
      entidad,
      entidad_id: entidadId,
      antes: antes && JSON.stringify(antes),
      despues: despues && JSON.stringify(despues),
    })
    .execute();
}
