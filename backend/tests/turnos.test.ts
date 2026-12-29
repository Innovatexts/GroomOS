import { beforeEach, expect, test } from 'vitest';
import { enBarberia, type Tx } from '../src/shared/db.ts';
import { anulacion, db, nuevaCita, sembrarBarberia, type Barberia } from './datos.ts';

let a: Barberia;
beforeEach(async () => {
  a = await sembrarBarberia();
});

const en = <T>(accion: (tx: Tx) => Promise<T>) => enBarberia(db, a.contexto, accion);
const crear = (cita: ReturnType<typeof nuevaCita>) =>
  en((tx) => tx.insertInto('citas').values(cita).execute());

test('un barbero no tiene citas solapadas, pero sí seguidas', async () => {
  await crear(nuevaCita(a, '10:00', '10:30'));
  await expect(crear(nuevaCita(a, '10:15', '10:45'))).rejects.toThrow(/citas_sin_solape/);
  await crear(nuevaCita(a, '10:30', '11:00'));
});

test('si varias personas reservan la misma hora a la vez, solo una lo logra', async () => {
  const intentos = await Promise.allSettled(
    Array.from({ length: 8 }, () => crear(nuevaCita(a, '10:00', '10:30'))),
  );
  expect(intentos.filter((i) => i.status === 'fulfilled')).toHaveLength(1);
});

test('cancelar exige motivo, libera la hora y es definitivo', async () => {
  const cita = nuevaCita(a, '10:00', '10:30');
  await crear(cita);
  const cambiar = (cambios: object) =>
    en((tx) => tx.updateTable('citas').set(cambios).where('id', '=', cita.id).execute());

  await expect(cambiar({ estado: 'cancelada' })).rejects.toThrow(/check constraint/);
  await expect(cambiar({ estado: 'cancelada', ...anulacion(a, '  ') })).rejects.toThrow(
    /check constraint/,
  );
  await cambiar({ estado: 'cancelada', ...anulacion(a) });
  await crear(nuevaCita(a, '10:00', '10:30'));
  await expect(
    cambiar({ estado: 'pendiente', anulado_en: null, anulado_por: null, motivo_anulacion: null }),
  ).rejects.toThrow(/ya está anulado/);
});

test('las citas no se borran', async () => {
  await expect(en((tx) => tx.deleteFrom('citas').execute())).rejects.toThrow(/permission denied/);
});

test('la cita conserva el nombre y el precio aunque cambie el servicio', async () => {
  const cita = nuevaCita(a, '10:00', '10:30');
  await crear(cita);
  const guardada = await en(async (tx) => {
    await tx
      .updateTable('servicios')
      .set({ nombre: 'Corte premium', precio: 40000 })
      .where('id', '=', a.servicio)
      .execute();
    return tx
      .selectFrom('citas')
      .select(['servicio_nombre', 'precio'])
      .where('id', '=', cita.id)
      .executeTakeFirstOrThrow();
  });
  expect(guardada).toEqual({ servicio_nombre: 'Corte', precio: 25000 });
});

test('el horario base de un barbero no se solapa el mismo día', async () => {
  const horario = (hora_inicio: string, hora_fin: string) =>
    en((tx) =>
      tx
        .insertInto('disponibilidad')
        .values({ barberia_id: a.id, personal_id: a.barbero, dia_semana: 1, hora_inicio, hora_fin })
        .execute(),
    );
  await horario('08:00', '12:00');
  await horario('14:00', '18:00');
  await expect(horario('11:00', '15:00')).rejects.toThrow(/disponibilidad_sin_solape/);
});
