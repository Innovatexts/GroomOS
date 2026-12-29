import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { beforeEach, expect, test } from 'vitest';
import { enBarberia, type Tx } from '../src/shared/db.ts';
import {
  anulacion,
  db,
  nuevaCita,
  nuevoMovimiento,
  sembrarBarberia,
  type Barberia,
} from './datos.ts';

let a: Barberia;
let turno: string;

const en = <T>(accion: (tx: Tx) => Promise<T>) => enBarberia(db, a.contexto, accion);
const abrirTurno = () => {
  const id = randomUUID();
  return en((tx) =>
    tx
      .insertInto('turnos_caja')
      .values({ id, barberia_id: a.id, sede_id: a.sede, base_inicial: 50000 })
      .execute(),
  ).then(() => id);
};
const cerrarTurno = () =>
  en((tx) =>
    tx
      .insertInto('cierres_caja')
      .values({
        barberia_id: a.id,
        turno_caja_id: turno,
        efectivo_esperado: 75000,
        efectivo_contado: 74000,
      })
      .returning('diferencia')
      .executeTakeFirstOrThrow(),
  );
const registrar = async () => {
  const movimiento = nuevoMovimiento(a, turno);
  await en((tx) => tx.insertInto('movimientos_caja').values(movimiento).execute());
  return movimiento.id;
};
const anular = (id: string) =>
  en((tx) => tx.updateTable('movimientos_caja').set(anulacion(a)).where('id', '=', id).execute());

beforeEach(async () => {
  a = await sembrarBarberia();
  turno = await abrirTurno();
});

test('los movimientos no se borran ni cambian de valor', async () => {
  await registrar();
  await expect(en((tx) => tx.deleteFrom('movimientos_caja').execute())).rejects.toThrow(
    /permission denied/,
  );
  await expect(
    en((tx) => tx.updateTable('movimientos_caja').set({ valor: 1 }).execute()),
  ).rejects.toThrow(/permission denied/);
});

test('un movimiento se anula una sola vez', async () => {
  const id = await registrar();
  await anular(id);
  await expect(anular(id)).rejects.toThrow(/ya está anulado/);
});

test('solo hay un turno de caja abierto por sede', async () => {
  await expect(abrirTurno()).rejects.toThrow(/turnos_caja_uno_abierto/);
});

test('una cita se cobra una sola vez, salvo que se anule la venta', async () => {
  const cita = nuevaCita(a, '10:00', '10:30');
  await en((tx) => tx.insertInto('citas').values(cita).execute());
  const vender = () =>
    en((tx) =>
      tx
        .insertInto('ventas')
        .values({ barberia_id: a.id, turno_caja_id: turno, cita_id: cita.id, total: 25000 })
        .execute(),
    );
  await vender();
  await expect(vender()).rejects.toThrow(/ventas_cita_una_vez/);
  await en((tx) => tx.updateTable('ventas').set(anulacion(a)).execute());
  await vender();
});

test('un turno cerrado queda congelado', async () => {
  const id = await registrar();
  expect(await cerrarTurno()).toEqual({ diferencia: -1000 });

  await expect(registrar()).rejects.toThrow(/está cerrado/);
  await expect(anular(id)).rejects.toThrow(/está cerrado/);
  await expect(
    en((tx) => tx.updateTable('turnos_caja').set({ cerrado_en: null }).execute()),
  ).rejects.toThrow(/cerrado no se puede/);
  await abrirTurno();
});

test('un movimiento no entra a un turno que se está cerrando', async () => {
  const cierre = Promise.withResolvers<void>();
  const listo = Promise.withResolvers<void>();
  const cerrando = en(async (tx) => {
    await tx
      .insertInto('cierres_caja')
      .values({
        barberia_id: a.id,
        turno_caja_id: turno,
        efectivo_esperado: 50000,
        efectivo_contado: 50000,
      })
      .execute();
    listo.resolve();
    await cierre.promise;
  });
  await listo.promise;
  const movimiento = registrar().then(
    () => 'registrado',
    (error: Error) => error.message,
  );
  // Da tiempo a que el movimiento llegue a la base: debe quedar esperando al cierre.
  expect(await Promise.race([movimiento, setTimeout(500, 'esperando')])).toBe('esperando');
  cierre.resolve();
  await cerrando;
  expect(await movimiento).toMatch(/está cerrado/);
});

test('la auditoría solo admite registros nuevos', async () => {
  await en((tx) =>
    tx
      .insertInto('auditoria')
      .values({ barberia_id: a.id, accion: 'servicio.cambiar_precio', entidad: 'servicios' })
      .execute(),
  );
  await expect(
    en((tx) => tx.updateTable('auditoria').set({ accion: 'otra' }).execute()),
  ).rejects.toThrow(/permission denied/);
  await expect(en((tx) => tx.deleteFrom('auditoria').execute())).rejects.toThrow(
    /permission denied/,
  );
});
