import type { DatosBarberia } from '@barberia/shared';
import { registrarAccion } from '../../shared/auditoria.ts';
import { enBarberia, type Conexion, type Contexto, type Tx } from '../../shared/db.ts';

/** La v1 maneja una sola sede por barbería: la que se crea al registrarla. */
export const sedePrincipal = (tx: Tx) =>
  tx
    .selectFrom('sedes')
    .select(['id', 'direccion'])
    .where('activo', '=', true)
    .orderBy('creado_en')
    .orderBy('id')
    .limit(1)
    .executeTakeFirstOrThrow();

const leerBarberia = (tx: Tx) =>
  tx
    .selectFrom('barberias')
    .select(['nombre', 'nit', 'telefono', 'correo', 'ciudad'])
    .executeTakeFirstOrThrow();

export function consultarBarberia(db: Conexion, contexto: Contexto): Promise<DatosBarberia> {
  return enBarberia(db, contexto, async (tx) => {
    const { direccion } = await sedePrincipal(tx);
    return { ...(await leerBarberia(tx)), direccion };
  });
}

export function editarBarberia(
  db: Conexion,
  contexto: Contexto,
  { direccion, ...datos }: DatosBarberia,
  ip: string,
) {
  const { barberiaId } = contexto;
  return enBarberia(db, contexto, async (tx) => {
    // De a un cambio a la vez, para que el registro de acciones diga la verdad.
    await tx.selectFrom('barberias').select('id').forUpdate().execute();
    const sede = await sedePrincipal(tx);
    const anterior: DatosBarberia = { ...(await leerBarberia(tx)), direccion: sede.direccion };
    const nuevo: DatosBarberia = { ...datos, direccion };
    const cambios = (Object.keys(nuevo) as (keyof DatosBarberia)[]).filter(
      (campo) => anterior[campo] !== nuevo[campo],
    );
    if (cambios.length === 0) return;

    await tx.updateTable('barberias').set(datos).where('id', '=', barberiaId).execute();
    await tx.updateTable('sedes').set({ direccion }).where('id', '=', sede.id).execute();
    const solo = (valores: DatosBarberia) =>
      Object.fromEntries(cambios.map((campo) => [campo, valores[campo]]));
    await registrarAccion(
      tx,
      { barberiaId, ip },
      {
        accion: 'barberia.editar',
        entidad: 'barberias',
        entidadId: barberiaId,
        antes: solo(anterior),
        despues: solo(nuevo),
      },
    );
  });
}
