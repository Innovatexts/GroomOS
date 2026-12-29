'use client';

import { useState } from 'react';
import { Campo, Formulario } from '@/components/formulario';
import { enviar } from '@/lib/api';

export function FormularioOlvido() {
  const [correo, setCorreo] = useState('');
  if (correo) {
    return (
      <div role="status">
        <p>
          Si <strong>{correo}</strong> tiene una cuenta, en unos minutos le llega un enlace para
          crear una contraseña nueva. Vence en 1 hora.
        </p>
        <p>¿No llega? Revisa la carpeta de correo no deseado.</p>
      </div>
    );
  }
  return (
    <Formulario
      boton="Enviarme el enlace"
      alEnviar={async (datos) => {
        await enviar('POST', '/contrasena/olvido', datos);
        setCorreo(datos.correo!);
      }}
    >
      <Campo name="correo" etiqueta="Correo" type="email" autoComplete="username" />
    </Formulario>
  );
}
