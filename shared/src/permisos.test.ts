import { expect, test } from 'vitest';
import { puede } from './permisos.ts';

test('basta con que uno de los roles tenga el permiso', () => {
  expect(puede(['barbero'], 'servicios.editar')).toBe(false);
  expect(puede(['barbero', 'dueno'], 'servicios.editar')).toBe(true);
  expect(puede(['cliente'], 'servicios.ver')).toBe(false);
  expect(puede([], 'servicios.ver')).toBe(false);
});
