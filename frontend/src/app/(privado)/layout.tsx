import Link from 'next/link';
import type { ReactNode } from 'react';
import { exigirSesion } from '@/lib/sesion';

export default async function DisenoPrivado({ children }: { children: ReactNode }) {
  const { barberia, barberias } = await exigirSesion();
  return (
    <>
      <header className="cabecera">
        <p>{barberia?.nombre ?? 'GroomOS'}</p>
        <nav aria-label="Principal">
          {barberia && barberias.length > 1 && (
            <Link href="/elegir-barberia" aria-label="Cambiar de barbería">
              Cambiar
            </Link>
          )}
          <Link href="/mi-cuenta">Mi cuenta</Link>
        </nav>
      </header>
      {children}
    </>
  );
}
