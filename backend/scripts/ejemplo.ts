import type { Rol } from '@barberia/shared';
import { sql } from 'kysely';
import { cifrarContrasena } from '../src/modules/auth/secretos.ts';
import { crearConexion } from '../src/shared/db.ts';

export const CLAVE_EJEMPLO = 'barberia-ejemplo';

const CUENTAS = [
  { cuenta: 'dueno', nombre: 'Camila Ríos', roles: { centro: ['dueno', 'barbero'] } },
  { cuenta: 'recepcion', nombre: 'Laura Gómez', roles: { centro: ['recepcion'] } },
  { cuenta: 'barbero', nombre: 'Yeison Mora', roles: { centro: ['barbero'] } },
  { cuenta: 'varias', nombre: 'Andrés Peña', roles: { centro: ['barbero'], norte: ['dueno'] } },
  { cuenta: 'sin-barberia', nombre: 'Diana Cruz', roles: {} },
] as const;

/** Cuentas inventadas para desarrollo. Repetirlo les devuelve la contraseña original. */
export async function sembrarEjemplo(urlDueno: string, dominio: string): Promise<string[]> {
  // Su contraseña es pública: nunca deben existir fuera de este equipo.
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(urlDueno).hostname)) {
    throw new Error('Las cuentas de ejemplo solo se crean en una base de este equipo');
  }
  const db = crearConexion(urlDueno);
  try {
    const contrasena_hash = await cifrarContrasena(CLAVE_EJEMPLO);
    return await db.transaction().execute(async (tx) => {
      const barberias = new Map<string, { id: string; sede: string }>();
      for (const [clave, nombre] of [
        ['centro', 'Barbería La Novena'],
        ['norte', 'Barbería El Poste'],
      ] as const) {
        const { id } = await tx
          .insertInto('barberias')
          .values({ slug: `${clave}-${dominio.replaceAll('.', '-')}`, nombre })
          .onConflict((c) => c.column('slug').doUpdateSet({ nombre }))
          .returning('id')
          .executeTakeFirstOrThrow();
        // Las fichas apuntan a una sede. Si ya existe, se usa esa.
        const existente = await tx
          .selectFrom('sedes')
          .select('id')
          .where('barberia_id', '=', id)
          .executeTakeFirst();
        const sede =
          existente ??
          (await tx
            .insertInto('sedes')
            .values({ barberia_id: id, nombre: 'Principal' })
            .returning('id')
            .executeTakeFirstOrThrow());
        barberias.set(clave, { id, sede: sede.id });
      }
      const correos: string[] = [];
      for (const { cuenta, nombre, roles } of CUENTAS) {
        const correo = `${cuenta}@${dominio}`;
        const { id: usuario_id } = await tx
          .insertInto('usuarios')
          .values({ correo, nombre, contrasena_hash, correo_verificado_en: sql<Date>`now()` })
          .onConflict((c) => c.column('correo').doUpdateSet({ nombre, contrasena_hash }))
          .returning('id')
          .executeTakeFirstOrThrow();
        for (const [clave, lista] of Object.entries<readonly Rol[]>(roles)) {
          const { id: barberia_id, sede: sede_id } = barberias.get(clave)!;
          const atiende = lista.includes('barbero');
          await tx
            .insertInto('personal')
            .values({ barberia_id, sede_id, usuario_id, nombre, atiende })
            .onConflict((c) => c.doNothing())
            .execute();
          for (const rol of lista) {
            await tx
              .insertInto('roles_usuario')
              .values({ barberia_id, usuario_id, rol })
              .onConflict((c) => c.doNothing())
              .execute();
          }
        }
        correos.push(correo);
      }
      return correos;
    });
  } finally {
    await db.destroy();
  }
}
