import type { Metadata } from 'next';
import { BotonSalir, FormularioContrasena, FormularioDatos } from '@/features/acceso/cuenta';
import { exigirSesion } from '@/lib/sesion';

export const metadata: Metadata = { title: 'Mi cuenta' };

export default async function MiCuenta() {
  const { usuario } = await exigirSesion();
  return (
    <main className="angosto">
      <h1>Mi cuenta</h1>
      <p>
        Ingresas con <strong>{usuario.correo}</strong>
      </p>
      <section aria-labelledby="datos">
        <h2 id="datos">Tus datos</h2>
        <FormularioDatos usuario={usuario} />
      </section>
      <section aria-labelledby="contrasena">
        <h2 id="contrasena">Contraseña</h2>
        <FormularioContrasena correo={usuario.correo} />
      </section>
      <section aria-labelledby="salir">
        <h2 id="salir">Salir de la cuenta</h2>
        <p>Si usas un celular o computador prestado, sal al terminar.</p>
        <BotonSalir />
        <BotonSalir todos />
      </section>
    </main>
  );
}
