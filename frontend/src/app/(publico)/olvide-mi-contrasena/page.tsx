import type { Metadata } from 'next';
import Link from 'next/link';
import { FormularioOlvido } from '@/features/acceso/olvido';

export const metadata: Metadata = { title: 'Olvidé mi contraseña' };

export default function OlvideMiContrasena() {
  return (
    <main className="angosto">
      <h1>Olvidé mi contraseña</h1>
      <p>Escribe el correo con el que ingresas y te enviamos un enlace para crear una nueva.</p>
      <FormularioOlvido />
      <p>
        <Link href="/ingresar">Volver a ingresar</Link>
      </p>
    </main>
  );
}
