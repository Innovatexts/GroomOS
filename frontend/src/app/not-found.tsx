import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Página no encontrada' };

export default function NoEncontrada() {
  return (
    <main className="angosto">
      <h1>Esta página no existe</h1>
      <p>Revisa la dirección o vuelve al inicio.</p>
      <Link className="boton" href="/">
        Ir al inicio
      </Link>
    </main>
  );
}
