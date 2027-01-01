'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Campo, Formulario } from '@/components/formulario';
import { enviar } from '@/lib/api';
import { useCodigoDelEnlace } from '@/lib/enlace';

export function FormularioNuevaContrasena() {
  const token = useCodigoDelEnlace();
  const [guardada, setGuardada] = useState(false);

  if (guardada) {
    return (
      <div role="status">
        <p>Tu contraseña nueva quedó guardada. Cerramos tu cuenta en los demás dispositivos.</p>
        <Link className="boton" href="/ingresar">
          Ingresar
        </Link>
      </div>
    );
  }
  if (token === '') {
    return <p className="aviso">Este enlace está incompleto. Ábrelo de nuevo desde el correo.</p>;
  }
  return (
    <Formulario
      boton="Guardar contraseña"
      alEnviar={async (datos) => {
        await enviar('POST', '/contrasena/restablecer', { ...datos, token });
        setGuardada(true);
      }}
    >
      <Campo
        name="contrasena"
        etiqueta="Contraseña nueva"
        ayuda="10 caracteres o más. Una frase corta es fácil de recordar."
        type="password"
        autoComplete="new-password"
      />
    </Formulario>
  );
}
