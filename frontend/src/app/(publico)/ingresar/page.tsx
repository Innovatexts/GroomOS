import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormularioIngresar } from '@/features/acceso/ingresar';
import { leerSesion } from '@/lib/sesion';

export const metadata: Metadata = { title: 'Ingresar' };

export default async function Ingresar() {
  if (await leerSesion()) redirect('/');
  return (
    <main className="angosto">
      <h1>Entra a tu barbería</h1>
      <FormularioIngresar />
      <p>
        <Link href="/olvide-mi-contrasena">Olvidé mi contraseña</Link>
      </p>
    </main>
  );
}
