import { expect, test } from 'vitest';
import { erroresPorCampo } from './acceso.ts';
import { esquemaBarberia, esquemaCrearBarberia } from './barberia.ts';
import { nombrarRoles } from './roles.ts';

const DATOS = {
  nombre: 'La Novena',
  nit: '',
  telefono: '',
  correo: '',
  ciudad: 'Medellín',
  direccion: '',
};
const nit = (valor: string) => esquemaBarberia.safeParse({ ...DATOS, nit: valor }).data?.nit;

test('lo opcional vacío se guarda como "sin dato"', () => {
  expect(esquemaBarberia.parse(DATOS)).toEqual({
    nombre: 'La Novena',
    nit: null,
    telefono: null,
    correo: null,
    ciudad: 'Medellín',
    direccion: null,
  });
  const error = esquemaBarberia.safeParse({ ...DATOS, nombre: ' ', correo: 'ana' }).error!;
  expect(erroresPorCampo(error)).toEqual({
    nombre: 'Completa este campo.',
    correo: 'Escribe un correo válido.',
  });
});

test('el NIT se guarda igual sin importar cómo se escriba', () => {
  for (const escrito of ['900123456-7', '900.123.456-7', ' 900 123 456 - 7 ']) {
    expect(nit(escrito), escrito).toBe('900123456-7');
  }
  expect(nit('1020304050')).toBe('1020304050');
  for (const malo of ['123', 'NIT 900123456', '900123456-77'])
    expect(nit(malo), malo).toBeUndefined();
});

test('la dirección web solo admite lo que cabe en un enlace', () => {
  const { slug } = esquemaCrearBarberia.shape;
  for (const bueno of ['la-novena', 'barberia9']) expect(slug.safeParse(bueno).success).toBe(true);
  for (const malo of ['', 'La-Novena', 'peluquería', 'la novena', '-la', 'la--novena', 'a/b']) {
    expect(slug.safeParse(malo).success, malo).toBe(false);
  }
});

test('los roles se nombran siempre en el mismo orden', () => {
  expect(nombrarRoles(['barbero', 'dueno'])).toBe('dueño y barbero');
  expect(nombrarRoles(['recepcion', 'barbero', 'dueno'])).toBe('dueño, barbero y recepción');
});
