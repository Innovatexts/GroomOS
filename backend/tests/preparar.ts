import { recrearBase } from '../scripts/migraciones.ts';

export default () => recrearBase('barberia_pruebas').then(() => undefined);
