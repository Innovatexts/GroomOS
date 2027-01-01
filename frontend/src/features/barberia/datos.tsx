'use client';

import type { DatosBarberia } from '@barberia/shared';
import { useRouter } from 'next/navigation';
import { Campo, Formulario } from '@/components/formulario';
import { enviar } from '@/lib/api';

export function FormularioBarberia({ datos }: { datos: DatosBarberia }) {
  const router = useRouter();
  return (
    <Formulario
      boton="Guardar datos"
      exito="Datos guardados."
      alEnviar={async (nuevos) => {
        await enviar('PATCH', '/barberia', nuevos);
        router.refresh();
      }}
    >
      <Campo name="nombre" etiqueta="Nombre" defaultValue={datos.nombre} />
      <Campo name="ciudad" etiqueta="Ciudad" defaultValue={datos.ciudad ?? ''} />
      <Campo
        name="direccion"
        etiqueta="Dirección (opcional)"
        defaultValue={datos.direccion ?? ''}
      />
      <Campo
        name="telefono"
        etiqueta="Teléfono (opcional)"
        type="tel"
        defaultValue={datos.telefono ?? ''}
      />
      <Campo
        name="correo"
        etiqueta="Correo (opcional)"
        type="email"
        defaultValue={datos.correo ?? ''}
      />
      <Campo
        name="nit"
        etiqueta="NIT (opcional)"
        ayuda="Con el dígito de verificación, por ejemplo 900123456-7."
        defaultValue={datos.nit ?? ''}
      />
    </Formulario>
  );
}
