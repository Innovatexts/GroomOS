import {
  esquemaAceptarConCuenta,
  esquemaAceptarSinCuenta,
  nombrarRoles,
  type Invitacion,
  type Rol,
} from '@barberia/shared';
import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { registrarAccion } from '../../shared/auditoria.ts';
import type { Mensaje } from '../../shared/correo.ts';
import { enAcceso, enBarberia, pasoDeAcceso, type Conexion, type Tx } from '../../shared/db.ts';
import { ErrorApp, validar } from '../../shared/errores.ts';
import { comprobarIngreso } from '../auth/cuentas.ts';
import { cifrarContrasena, crearToken, hashToken } from '../auth/secretos.ts';

export interface NuevaInvitacion {
  barberiaId: string;
  personalId: string;
  correo: string;
  roles: Rol[];
}

/** Crea la invitación y anula la que esa persona tuviera pendiente. El código solo va en el correo. */
export async function crearInvitacion(
  tx: Tx,
  { barberiaId, personalId, correo, roles }: NuevaInvitacion,
): Promise<string> {
  const { token, hash } = crearToken();
  await tx
    .updateTable('invitaciones')
    .set({ anulada_en: sql<Date>`now()` })
    .where('personal_id', '=', personalId)
    .where('aceptada_en', 'is', null)
    .where('anulada_en', 'is', null)
    .execute();
  await tx
    .insertInto('invitaciones')
    .values({
      barberia_id: barberiaId,
      personal_id: personalId,
      correo,
      roles,
      token_hash: hash,
      expira_en: sql<Date>`now() + interval '7 days'`,
    })
    .execute();
  return token;
}

export function correoDeInvitacion(
  appUrl: string,
  {
    correo,
    barberia,
    roles,
    token,
  }: { correo: string; barberia: string; roles: Rol[]; token: string },
): Mensaje {
  return {
    para: correo,
    asunto: `${barberia} te invita a GroomOS`,
    // El código va después de "#": el navegador no lo envía y no queda en registros.
    texto: `${barberia} te invita a entrar a su equipo en GroomOS como ${nombrarRoles(roles)}.

Abre este enlace para aceptar. Sirve una sola vez y vence en 7 días:
${appUrl}/invitacion#${token}

Si no esperabas esta invitación, ignora este correo: no se crea ninguna cuenta.`,
  };
}

/** La invitación de un enlace, si todavía sirve. Si no, explica qué hacer. */
async function buscarInvitacion(db: Conexion, token: string) {
  const fila = await enAcceso(db, (tx) =>
    tx
      .selectFrom('invitaciones as i')
      .innerJoin('barberias as b', 'b.id', 'i.barberia_id')
      .leftJoin('usuarios as u', 'u.correo', 'i.correo')
      .select([
        'i.id',
        'i.barberia_id',
        'i.personal_id',
        'i.correo',
        'i.roles',
        'i.creado_por',
        'i.aceptada_en',
        'i.anulada_en',
        'b.nombre as barberia',
        'b.estado',
        'u.id as usuario_id',
        sql<boolean>`i.expira_en <= now()`.as('vencida'),
      ])
      .where('i.token_hash', '=', hashToken(token))
      .executeTakeFirst(),
  );
  if (!fila) {
    throw new ErrorApp(404, 'Este enlace no es válido. Ábrelo de nuevo desde el correo.');
  }
  if (fila.aceptada_en) throw yaUsada();
  if (fila.anulada_en || fila.vencida || fila.estado !== 'activa') {
    const quien = fila.creado_por ? `al dueño de ${fila.barberia}` : 'al equipo de GroomOS';
    throw new ErrorApp(410, `Esta invitación venció o fue anulada. Pídele otra ${quien}.`);
  }
  return { ...fila, roles: fila.roles as Rol[] };
}

const yaUsada = () =>
  new ErrorApp(410, 'Esta invitación ya se usó. Ingresa con tu correo y tu contraseña.');

export async function consultarInvitacion(db: Conexion, token: string): Promise<Invitacion> {
  const { barberia, roles, correo, usuario_id } = await buscarInvitacion(db, token);
  return { barberia, roles, correo, tieneCuenta: Boolean(usuario_id) };
}

/** Crea la cuenta si hace falta y da el acceso. Todo junto: nunca queda a medias. */
export async function aceptarInvitacion(
  db: Conexion,
  token: string,
  datos: unknown,
  ip: string,
): Promise<{ usuarioId: string; barberiaId: string }> {
  const invitacion = await buscarInvitacion(db, token);
  const { correo, roles, barberia_id: barberiaId, personal_id: personalId } = invitacion;
  const cuenta = invitacion.usuario_id
    ? { id: await ingresarConCuenta(db, correo, datos, ip) }
    : await prepararCuenta(datos);
  const usuarioId = cuenta.id;

  await enBarberia(db, { barberiaId, usuarioId }, async (tx) => {
    // Gasta el enlace antes que nada: si se abre dos veces a la vez, solo una sigue.
    const { numUpdatedRows } = await tx
      .updateTable('invitaciones')
      .set({ aceptada_en: sql<Date>`now()` })
      .where('id', '=', invitacion.id)
      .where('aceptada_en', 'is', null)
      .where('anulada_en', 'is', null)
      .where('expira_en', '>', sql<Date>`now()`)
      .executeTakeFirst();
    if (!numUpdatedRows) throw yaUsada();

    await pasoDeAcceso(tx, () =>
      'contrasena_hash' in cuenta
        ? crearCuenta(tx, correo, cuenta)
        : verificarCorreo(tx, usuarioId),
    );

    const otraFicha = await tx
      .selectFrom('personal')
      .select('id')
      .where('usuario_id', '=', usuarioId)
      .where('id', '!=', personalId)
      .executeTakeFirst();
    if (otraFicha) {
      throw new ErrorApp(
        409,
        'Ya haces parte de esta barbería. Pídele al dueño que revise tus roles.',
      );
    }
    const ficha = await tx
      .updateTable('personal')
      .set({ usuario_id: usuarioId })
      .where('id', '=', personalId)
      .where('activo', '=', true)
      .where((donde) =>
        donde.or([donde('usuario_id', 'is', null), donde('usuario_id', '=', usuarioId)]),
      )
      .executeTakeFirst();
    if (!ficha.numUpdatedRows) {
      throw new ErrorApp(410, 'Esta invitación ya no sirve. Pídele otra a quien te invitó.');
    }

    for (const rol of roles) {
      await tx
        .insertInto('roles_usuario')
        .values({ barberia_id: barberiaId, usuario_id: usuarioId, rol })
        .onConflict((c) =>
          c.columns(['barberia_id', 'usuario_id', 'rol']).doUpdateSet({ activo: true }),
        )
        .execute();
    }
    await registrarAccion(
      tx,
      { barberiaId, ip },
      {
        accion: 'acceso.aceptar_invitacion',
        entidad: 'personal',
        entidadId: personalId,
        despues: { roles },
      },
    );
  });
  return { usuarioId, barberiaId };
}

async function ingresarConCuenta(db: Conexion, correo: string, datos: unknown, ip: string) {
  const { contrasena } = validar(esquemaAceptarConCuenta, datos);
  try {
    return await comprobarIngreso(db, { correo, contrasena }, ip);
  } catch (error) {
    if (!(error instanceof ErrorApp) || error.estado !== 401) throw error;
    // Quien tiene el enlace ya sabe que el correo tiene cuenta: se puede ser preciso.
    throw new ErrorApp(422, 'Revisa los datos marcados.', {
      contrasena: 'No es la contraseña de tu cuenta.',
    });
  }
}

async function prepararCuenta(datos: unknown) {
  const { nombre, contrasena } = validar(esquemaAceptarSinCuenta, datos);
  return { id: randomUUID(), nombre, contrasena_hash: await cifrarContrasena(contrasena) };
}

async function crearCuenta(
  tx: Tx,
  correo: string,
  cuenta: { id: string; nombre: string; contrasena_hash: string },
) {
  const creada = await tx
    .insertInto('usuarios')
    // El enlace llegó a ese correo: queda verificado.
    .values({ ...cuenta, correo, correo_verificado_en: sql<Date>`now()` })
    .onConflict((c) => c.column('correo').doNothing())
    .returning('id')
    .executeTakeFirst();
  if (!creada) {
    throw new ErrorApp(409, 'Ya tienes una cuenta con este correo. Abre el enlace de nuevo.');
  }
}

async function verificarCorreo(tx: Tx, usuarioId: string) {
  await tx
    .updateTable('usuarios')
    .set({ correo_verificado_en: sql<Date>`coalesce(correo_verificado_en, now())` })
    .where('id', '=', usuarioId)
    .execute();
}
