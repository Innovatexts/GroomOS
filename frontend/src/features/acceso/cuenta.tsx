'use client';

import type { SesionActual } from '@barberia/shared';
import { useRouter } from 'next/navigation';
import { Campo, Formulario } from '@/components/formulario';
import { enviar, irA } from '@/lib/api';

export function FormularioDatos({ usuario }: Pick<SesionActual, 'usuario'>) {
  const router = useRouter();
  return (
    <Formulario
      boton="Guardar datos"
      exito="Datos guardados."
      alEnviar={async (datos) => {
        await enviar('PATCH', '/cuenta', datos);
        router.refresh();
      }}
    >
      <Campo name="nombre" etiqueta="Nombre" defaultValue={usuario.nombre} autoComplete="name" />
      <Campo
        name="telefono"
        etiqueta="Teléfono (opcional)"
        type="tel"
        defaultValue={usuario.telefono ?? ''}
        autoComplete="tel"
      />
    </Formulario>
  );
}

export function FormularioContrasena({ correo }: { correo: string }) {
  return (
    <Formulario
      boton="Cambiar contraseña"
      exito="Contraseña cambiada. Cerramos tu cuenta en los demás dispositivos."
      limpiar
      alEnviar={({ actual, contrasena }) =>
        enviar('PUT', '/cuenta/contrasena', { actual, contrasena })
      }
    >
      {/* Le dice al administrador de contraseñas de qué cuenta se trata. */}
      <input type="hidden" name="correo" value={correo} autoComplete="username" />
      <Campo
        name="actual"
        etiqueta="Contraseña actual"
        type="password"
        autoComplete="current-password"
      />
      <Campo
        name="contrasena"
        etiqueta="Contraseña nueva"
        ayuda="10 caracteres o más."
        type="password"
        autoComplete="new-password"
      />
    </Formulario>
  );
}

export function BotonSalir({ todos }: { todos?: boolean }) {
  return (
    <Formulario
      boton={todos ? 'Salir de todos los dispositivos' : 'Salir'}
      suave
      alEnviar={async () => {
        await enviar('DELETE', todos ? '/sesiones' : '/sesion');
        irA('/ingresar');
      }}
    />
  );
}
