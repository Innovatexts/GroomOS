import type { Metadata } from 'next';
import { ListaBarberias } from '@/features/acceso/barberias';
import { BotonSalir } from '@/features/acceso/cuenta';
import { exigirSesion } from '@/lib/sesion';

export const metadata: Metadata = { title: 'Elegir barbería' };

export default async function ElegirBarberia() {
  const sesion = await exigirSesion();
  if (sesion.barberias.length === 0) {
    return (
      <main className="angosto">
        <h1>Todavía no tienes barbería</h1>
        <p>
          Pídele al dueño que te invite con el correo <strong>{sesion.usuario.correo}</strong>.
        </p>
        <BotonSalir />
      </main>
    );
  }
  return (
    <main className="angosto">
      <h1>¿En cuál barbería vas a trabajar?</h1>
      <ListaBarberias {...sesion} />
    </main>
  );
}
