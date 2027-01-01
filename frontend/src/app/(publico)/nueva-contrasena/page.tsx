import type { Metadata } from 'next';
import Link from 'next/link';
import { FormularioNuevaContrasena } from '@/features/acceso/nueva-contrasena';

export const metadata: Metadata = { title: 'Contraseña nueva' };

export default function NuevaContrasena() {
  return (
    <main className="angosto">
      <h1>Crea tu contraseña nueva</h1>
      <FormularioNuevaContrasena />
      <p>
        <Link href="/olvide-mi-contrasena">Pedir otro enlace</Link>
      </p>
    </main>
  );
}
