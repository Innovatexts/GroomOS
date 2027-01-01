import { sql } from 'kysely';
import { beforeAll, expect, test } from 'vitest';
import { enAcceso, enBarberia } from '../src/shared/db.ts';
import { admin, db, nuevaCita, nuevoMovimiento, sembrarBarberia, type Barberia } from './datos.ts';

let a: Barberia;
let b: Barberia;
let citaB: string;

beforeAll(async () => {
  a = await sembrarBarberia();
  b = await sembrarBarberia();
  // B tiene una fila en cada tabla de negocio: así "A no ve nada" significa algo.
  citaB = await enBarberia(db, b.contexto, async (tx) => {
    const barberia_id = b.id;
    const cita = nuevaCita(b, '10:00', '10:30');
    await tx.insertInto('citas').values(cita).execute();
    await tx
      .insertInto('personal_servicios')
      .values({ barberia_id, personal_id: b.barbero, servicio_id: b.servicio })
      .execute();
    await tx
      .insertInto('disponibilidad')
      .values({
        barberia_id,
        personal_id: b.barbero,
        dia_semana: 1,
        hora_inicio: '08:00',
        hora_fin: '18:00',
      })
      .execute();
    await tx
      .insertInto('bloqueos')
      .values({
        barberia_id,
        tipo: 'festivo',
        inicio: '2027-01-12T00:00-05:00',
        fin: '2027-01-13T00:00-05:00',
      })
      .execute();
    await tx
      .insertInto('invitaciones')
      .values({
        barberia_id,
        personal_id: b.barbero,
        correo: 'barbero@ejemplo.co',
        roles: ['barbero'],
        token_hash: Buffer.from(b.id),
        expira_en: '2027-01-20T00:00-05:00',
      })
      .execute();
    const aviso = await tx
      .insertInto('avisos_privacidad')
      .values({ barberia_id, version: 1, texto: 'Aviso' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await tx
      .insertInto('consentimientos')
      .values({
        barberia_id,
        cliente_id: b.cliente,
        aviso_id: aviso.id,
        finalidad: 'servicio',
        canal: 'recepcion',
      })
      .execute();
    await tx
      .insertInto('fila_virtual')
      .values({
        barberia_id,
        sede_id: b.sede,
        servicio_id: b.servicio,
        nombre_visitante: 'Visitante',
      })
      .execute();
    const turno = await tx
      .insertInto('turnos_caja')
      .values({ barberia_id, sede_id: b.sede, base_inicial: 0 })
      .returning('id')
      .executeTakeFirstOrThrow();
    const venta = await tx
      .insertInto('ventas')
      .values({ barberia_id, turno_caja_id: turno.id, cita_id: cita.id, total: 25000 })
      .returning('id')
      .executeTakeFirstOrThrow();
    await tx
      .insertInto('venta_items')
      .values({
        barberia_id,
        venta_id: venta.id,
        servicio_id: b.servicio,
        personal_id: b.barbero,
        servicio_nombre: 'Corte',
        precio: 25000,
      })
      .execute();
    await tx.insertInto('movimientos_caja').values(nuevoMovimiento(b, turno.id)).execute();
    await tx
      .insertInto('cierres_caja')
      .values({
        barberia_id,
        turno_caja_id: turno.id,
        efectivo_esperado: 25000,
        efectivo_contado: 25000,
      })
      .execute();
    await tx
      .insertInto('auditoria')
      .values({ barberia_id, accion: 'caja.cerrar', entidad: 'turnos_caja' })
      .execute();
    return cita.id;
  });
});

async function tablasConBarberia() {
  const { rows } = await sql<{ tabla: string; protegida: boolean }>`
    select c.relname as tabla, c.relrowsecurity and c.relforcerowsecurity as protegida
      from pg_class c join pg_attribute a on a.attrelid = c.oid
     where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace
       and a.attname = 'barberia_id' and c.relname <> 'sesiones'
     order by 1`.execute(admin);
  return rows;
}

test('toda tabla con barberia_id tiene acceso por fila', async () => {
  const tablas = await tablasConBarberia();
  expect(tablas.length).toBeGreaterThan(0);
  expect(tablas.filter((t) => !t.protegida)).toEqual([]);
});

test('una barbería no ve filas de otra en ninguna tabla', async () => {
  for (const { tabla } of await tablasConBarberia()) {
    const contar = sql<{ n: number }>`
      select count(*)::int as n from ${sql.table(tabla)} where barberia_id = ${b.id}`;
    const desdeB = await enBarberia(db, b.contexto, (tx) => contar.execute(tx));
    const desdeA = await enBarberia(db, a.contexto, (tx) => contar.execute(tx));
    expect(desdeB.rows[0]?.n, `${tabla}: falta un dato de prueba en B`).toBeGreaterThan(0);
    expect(desdeA.rows[0]?.n, `${tabla}: A ve datos de B`).toBe(0);
  }
});

test('una barbería solo se ve a sí misma y a sus usuarios', async () => {
  await enBarberia(db, a.contexto, async (tx) => {
    expect(await tx.selectFrom('barberias').select('id').execute()).toEqual([{ id: a.id }]);
    expect(await tx.selectFrom('usuarios').select('id').execute()).toEqual([{ id: a.usuario }]);
  });
});

test('una barbería no modifica ni crea datos en otra', async () => {
  const resultado = await enBarberia(db, a.contexto, (tx) =>
    tx.updateTable('citas').set({ nota: 'x' }).where('id', '=', citaB).executeTakeFirst(),
  );
  expect(resultado.numUpdatedRows).toBe(0n);

  await expect(
    enBarberia(db, a.contexto, (tx) =>
      tx
        .insertInto('servicios')
        .values({ barberia_id: b.id, nombre: 'Ajeno', duracion_min: 30, precio: 1 })
        .execute(),
    ),
  ).rejects.toThrow(/row-level security/);
});

test('una cita no puede apuntar al barbero de otra barbería', async () => {
  await expect(
    enBarberia(db, a.contexto, (tx) =>
      tx
        .insertInto('citas')
        .values({ ...nuevaCita(a, '15:00', '15:30'), personal_id: b.barbero })
        .execute(),
    ),
  ).rejects.toThrow(/foreign key/);
});

test('sin pasar por enBarberia el servidor no lee nada', async () => {
  await expect(db.selectFrom('citas').selectAll().execute()).rejects.toThrow(/permission denied/);
});

test('la barbería no queda fijada para la siguiente consulta de la misma conexión', async () => {
  await db.connection().execute(async (conexion) => {
    await enBarberia(conexion, a.contexto, async () => {});
    const { rows } = await sql<{ rol: string; barberia: string | null }>`
      select current_user as rol, nullif(current_setting('app.barberia_id', true), '') as barberia`.execute(
      conexion,
    );
    expect(rows).toEqual([{ rol: 'app_login', barberia: null }]);
  });
});

test('las contraseñas solo se leen desde el acceso, que no ve citas', async () => {
  const leerHash = () =>
    enBarberia(db, a.contexto, (tx) =>
      tx.selectFrom('usuarios').select('contrasena_hash').execute(),
    );
  await expect(leerHash()).rejects.toThrow(/permission denied/);

  const cuenta = await enAcceso(db, (tx) =>
    tx
      .selectFrom('usuarios')
      .innerJoin('roles_usuario', 'roles_usuario.usuario_id', 'usuarios.id')
      .select(['usuarios.contrasena_hash', 'roles_usuario.barberia_id'])
      .where('usuarios.id', '=', a.usuario)
      .execute(),
  );
  expect(cuenta).toEqual([{ contrasena_hash: 'hash', barberia_id: a.id }]);

  await expect(enAcceso(db, (tx) => tx.selectFrom('citas').select('id').execute())).rejects.toThrow(
    /permission denied/,
  );
});
