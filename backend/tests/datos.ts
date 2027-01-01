import { randomUUID } from 'node:crypto';
import { afterAll } from 'vitest';
import { crearConexion, type Contexto } from '../src/shared/db.ts';
import { urlsDe } from '../scripts/migraciones.ts';

const urls = urlsDe('barberia_pruebas');

/** Conexión del servidor, con los mismos permisos que en producción. */
export const db = crearConexion(urls.app);
/** Superusuario: solo para sembrar datos y revisar el catálogo. */
export const admin = crearConexion(urls.dueno);

afterAll(async () => {
  await db.destroy();
  await admin.destroy();
});

/** Cada prueba usa barberías propias, así los archivos pueden correr en paralelo. */
export async function sembrarBarberia() {
  const id = () => randomUUID();
  const barberia = {
    id: id(),
    usuario: id(),
    sede: id(),
    servicio: id(),
    barbero: id(),
    cliente: id(),
    efectivo: id(),
  };
  const barberia_id = barberia.id;

  await admin
    .insertInto('usuarios')
    .values({
      id: barberia.usuario,
      correo: `${barberia.usuario}@ejemplo.co`,
      nombre: 'Dueño',
      contrasena_hash: 'hash',
    })
    .execute();
  await admin
    .insertInto('barberias')
    .values({ id: barberia_id, slug: barberia_id, nombre: 'Barbería' })
    .execute();
  await admin
    .insertInto('roles_usuario')
    .values({ barberia_id, usuario_id: barberia.usuario, rol: 'dueno' })
    .execute();
  await admin
    .insertInto('sedes')
    .values({ id: barberia.sede, barberia_id, nombre: 'Principal' })
    .execute();
  await admin
    .insertInto('servicios')
    .values({
      id: barberia.servicio,
      barberia_id,
      nombre: 'Corte',
      duracion_min: 30,
      precio: 25000,
    })
    .execute();
  await admin
    .insertInto('personal')
    .values({ id: barberia.barbero, barberia_id, sede_id: barberia.sede, nombre: 'Barbero' })
    .execute();
  await admin
    .insertInto('clientes')
    .values({ id: barberia.cliente, barberia_id, nombre: 'Cliente' })
    .execute();
  await admin
    .insertInto('medios_pago')
    .values({ id: barberia.efectivo, barberia_id, nombre: 'Efectivo', es_efectivo: true })
    .execute();

  const contexto: Contexto = { barberiaId: barberia_id, usuarioId: barberia.usuario };
  return { ...barberia, contexto };
}

export type Barberia = Awaited<ReturnType<typeof sembrarBarberia>>;

/** Horas de Bogotá del 11 de enero de 2027. */
export function nuevaCita(barberia: Barberia, desde: string, hasta: string) {
  return {
    id: randomUUID(),
    barberia_id: barberia.id,
    sede_id: barberia.sede,
    cliente_id: barberia.cliente as string | null,
    personal_id: barberia.barbero,
    servicio_id: barberia.servicio,
    servicio_nombre: 'Corte',
    precio: 25000,
    inicio: `2027-01-11T${desde}:00-05:00`,
    fin: `2027-01-11T${hasta}:00-05:00`,
    origen: 'recepcion',
  };
}

export function nuevoMovimiento(barberia: Barberia, turno: string) {
  return {
    id: randomUUID(),
    barberia_id: barberia.id,
    turno_caja_id: turno,
    tipo: 'entrada',
    medio_pago_id: barberia.efectivo,
    valor: 25000,
    concepto: 'Corte',
  };
}

export function anulacion(barberia: Barberia, motivo = 'Se registró por error') {
  return { anulado_en: new Date(), anulado_por: barberia.usuario, motivo_anulacion: motivo };
}
