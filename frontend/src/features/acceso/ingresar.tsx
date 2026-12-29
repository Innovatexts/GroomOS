'use client';

import { Campo, Formulario } from '@/components/formulario';
import { enviar, irA } from '@/lib/api';

export function FormularioIngresar() {
  return (
    <Formulario
      boton="Ingresar"
      alEnviar={async (datos) => {
        await enviar('POST', '/sesion', datos);
        irA('/');
      }}
    >
      <Campo name="correo" etiqueta="Correo" type="email" autoComplete="username" />
      <Campo
        name="contrasena"
        etiqueta="Contraseña"
        type="password"
        autoComplete="current-password"
      />
    </Formulario>
  );
}
