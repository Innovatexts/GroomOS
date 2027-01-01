import { expect, test } from 'vitest';
import { erroresPorCampo, esquemaCuenta, esquemaIngresar, esquemaRestablecer } from './acceso.ts';

test('el correo se guarda sin espacios y en minúsculas', () => {
  const datos = esquemaIngresar.parse({ correo: ' Ana@Ejemplo.CO ', contrasena: ' x ' });
  // La contraseña no se recorta: un espacio puede ser parte de ella.
  expect(datos).toEqual({ correo: 'ana@ejemplo.co', contrasena: ' x ' });
});

test('los errores dicen qué corregir, en español', () => {
  const vacio = esquemaIngresar.safeParse({ correo: 'ana' });
  expect(erroresPorCampo(vacio.error!)).toEqual({
    correo: 'Escribe un correo válido.',
    contrasena: 'Completa este campo.',
  });
  const corta = esquemaRestablecer.safeParse({ token: 't', contrasena: '123456789' });
  expect(erroresPorCampo(corta.error!)).toEqual({ contrasena: 'Usa al menos 10 caracteres.' });
});

test('rechaza lo que la base no podría guardar', () => {
  const largo = { correo: `${'a'.repeat(250)}@ejemplo.co`, contrasena: 'x' };
  expect(esquemaIngresar.safeParse(largo).success).toBe(false);
  expect(esquemaCuenta.safeParse({ nombre: 'Ana\u0000B', telefono: '' }).success).toBe(false);
  expect(esquemaCuenta.safeParse({ nombre: 'José Ñáñez 💈', telefono: '' }).success).toBe(true);
});

test('el teléfono es opcional', () => {
  expect(esquemaCuenta.parse({ nombre: 'Ana', telefono: '' }).telefono).toBeNull();
  expect(esquemaCuenta.safeParse({ nombre: 'Ana', telefono: 'abc' }).success).toBe(false);
});
