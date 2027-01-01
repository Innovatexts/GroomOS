import type { DatosBarberia } from '@barberia/shared';
import type { Metadata } from 'next';
import { FormularioBarberia } from '@/features/barberia/datos';
import { leerConPermiso } from '@/lib/sesion';

export const metadata: Metadata = { title: 'Datos de la barbería' };

export default async function Barberia() {
  const datos = await leerConPermiso<DatosBarberia>('barberia.editar', '/barberia');
  return (
    <main className="angosto">
      <h1>Datos de la barbería</h1>
      <FormularioBarberia datos={datos} />
    </main>
  );
}
