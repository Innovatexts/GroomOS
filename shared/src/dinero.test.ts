import { expect, test } from 'vitest';
import { formatearPesos } from './dinero.ts';

test('muestra pesos con separador de miles y sin decimales', () => {
  // Intl separa el símbolo con un espacio de no separación.
  expect(formatearPesos(25000).replace(/\s/u, ' ')).toBe('$ 25.000');
  expect(formatearPesos(1250000).replace(/\s/u, ' ')).toBe('$ 1.250.000');
});
