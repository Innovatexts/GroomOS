import { sql } from 'kysely';
import type { EnviarCorreo } from '../../shared/correo.ts';
import { enAcceso, type Conexion, type Tx } from '../../shared/db.ts';
import { ErrorApp } from '../../shared/errores.ts';
import { confirmarIntento, reservarIntento } from './intentos.ts';
import { cifrarContrasena, contrasenaCorrecta, crearToken, hashToken } from './secretos.ts';
import { cerrarSesiones, type SesionActiva } from './sesiones.ts';

const ENLACES_POR_HORA = 3;

/** Devuelve el usuario, o el mismo error sea cual sea el dato equivocado. */
export async function comprobarIngreso(
  db: Conexion,
  { correo, contrasena }: { correo: string; contrasena: string },
  ip: string,
): Promise<string> {
  const intento = await reservarIntento(db, correo, ip);
  const usuario = await enAcceso(db, (tx) =>
    tx
      .selectFrom('usuarios')
      .select(['id', 'contrasena_hash'])
      .where('correo', '=', correo)
      .where('activo', '=', true)
      .executeTakeFirst(),
  );
  if (!(await contrasenaCorrecta(usuario?.contrasena_hash, contrasena)) || !usuario) {
    throw new ErrorApp(401, 'El correo o la contraseña no son correctos.');
  }
  await confirmarIntento(db, intento, correo, ip);
  return usuario.id;
}

export async function enviarEnlaceContrasena(
  db: Conexion,
  enviarCorreo: EnviarCorreo,
  appUrl: string,
  correo: string,
) {
  const { token, hash } = crearToken();
  const creado = await enAcceso(db, async (tx) => {
    const usuario = await tx
      .selectFrom('usuarios')
      .select('id')
      .where('correo', '=', correo)
      .where('activo', '=', true)
      .forUpdate()
      .executeTakeFirst();
    if (!usuario) return false;
    const { n } = await tx
      .selectFrom('tokens_usuario')
      .select(sql<number>`count(*)::int`.as('n'))
      .where('usuario_id', '=', usuario.id)
      .where('tipo', '=', 'restablecer_contrasena')
      .where('creado_en', '>', sql<Date>`now() - interval '1 hour'`)
      .executeTakeFirstOrThrow();
    if (n >= ENLACES_POR_HORA) return false;
    await tx
      .insertInto('tokens_usuario')
      .values({
        usuario_id: usuario.id,
        tipo: 'restablecer_contrasena',
        token_hash: hash,
        expira_en: sql<Date>`now() + interval '1 hour'`,
      })
      .execute();
    return true;
  });
  if (!creado) return;
  await enviarCorreo({
    para: correo,
    asunto: 'Crea una contraseña nueva',
    // El código va después de "#": el navegador no lo envía y no queda en registros.
    texto: `Recibimos una solicitud para cambiar tu contraseña.

Abre este enlace para crear una nueva. Sirve una sola vez y vence en 1 hora:
${appUrl}/nueva-contrasena#${token}

Si no fuiste tú, ignora este correo: tu contraseña sigue igual.`,
  });
}

export async function restablecerContrasena(
  db: Conexion,
  { token, contrasena }: { token: string; contrasena: string },
) {
  const token_hash = hashToken(token);
  const vencido = () => new ErrorApp(410, 'El enlace venció o ya se usó. Pide uno nuevo.');
  const vigente = (tx: Tx) =>
    tx
      .selectFrom('tokens_usuario')
      .select('usuario_id')
      .where('token_hash', '=', token_hash)
      .where('tipo', '=', 'restablecer_contrasena')
      .where('usado_en', 'is', null)
      .where('expira_en', '>', sql<Date>`now()`);

  // Cifrar es costoso a propósito: primero se revisa que el enlace sirva.
  if (!(await enAcceso(db, (tx) => vigente(tx).executeTakeFirst()))) throw vencido();
  const contrasena_hash = await cifrarContrasena(contrasena);

  await enAcceso(db, async (tx) => {
    const enlace = await vigente(tx).forUpdate().executeTakeFirst();
    if (!enlace) throw vencido();
    const { correo } = await tx
      .updateTable('usuarios')
      .set({
        contrasena_hash,
        // Abrir el enlace demuestra que el correo es suyo.
        correo_verificado_en: sql<Date>`coalesce(correo_verificado_en, now())`,
      })
      .where('id', '=', enlace.usuario_id)
      .returning('correo')
      .executeTakeFirstOrThrow();
    // Gasta este enlace y cualquier otro que haya pedido.
    await tx
      .updateTable('tokens_usuario')
      .set({ usado_en: sql<Date>`now()` })
      .where('usuario_id', '=', enlace.usuario_id)
      .where('tipo', '=', 'restablecer_contrasena')
      .where('usado_en', 'is', null)
      .execute();
    // Salida para quien quedó bloqueado, por olvidarla o porque alguien más intentó entrar.
    await tx.deleteFrom('intentos_acceso').where('correo', '=', correo).execute();
    await cerrarSesiones(tx, enlace.usuario_id);
  });
}

export async function cambiarContrasena(
  db: Conexion,
  sesion: SesionActiva,
  { actual, contrasena }: { actual: string; contrasena: string },
  ip: string,
) {
  const { correo } = sesion.actual.usuario;
  const intento = await reservarIntento(db, correo, ip);
  const { contrasena_hash: guardado } = await enAcceso(db, (tx) =>
    tx
      .selectFrom('usuarios')
      .select('contrasena_hash')
      .where('id', '=', sesion.usuarioId)
      .executeTakeFirstOrThrow(),
  );
  if (!(await contrasenaCorrecta(guardado, actual))) {
    throw new ErrorApp(422, 'Revisa los datos marcados.', {
      actual: 'No es tu contraseña actual.',
    });
  }
  await confirmarIntento(db, intento, correo, ip);
  const contrasena_hash = await cifrarContrasena(contrasena);
  await enAcceso(db, async (tx) => {
    await tx
      .updateTable('usuarios')
      .set({ contrasena_hash })
      .where('id', '=', sesion.usuarioId)
      .execute();
    await cerrarSesiones(tx, sesion.usuarioId, sesion.id);
  });
}
