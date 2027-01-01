'use client';

import type { SesionActual } from '@barberia/shared';
import { Formulario } from '@/components/formulario';
import { enviar, irA } from '@/lib/api';

export function ListaBarberias({ barberias, barberia }: SesionActual) {
  return (
    <ul className="barberias">
      {barberias.map(({ id, nombre }) => (
        <li key={id} aria-current={id === barberia?.id ? 'true' : undefined}>
          <Formulario
            boton={nombre}
            suave
            alEnviar={async () => {
              await enviar('PUT', '/sesion/barberia', { barberiaId: id });
              irA('/');
            }}
          />
        </li>
      ))}
    </ul>
  );
}
