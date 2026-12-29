import { exigir } from '../scripts/migraciones.ts';

// Nombre fijo: preparar.ts borra y recrea esta base, y nunca debe apuntar a otra.
export const BASE_DE_PRUEBAS = 'barberia_pruebas';

function enBaseDePruebas(variable: string): string {
  const url = new URL(exigir(variable));
  url.pathname = `/${BASE_DE_PRUEBAS}`;
  return url.href;
}

export const urlDueno = () => enBaseDePruebas('DATABASE_URL_MIGRACIONES');
export const urlApp = () => enBaseDePruebas('DATABASE_URL');
