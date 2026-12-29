'use client';

import { useEffect, useState } from 'react';

const MENSAJES = {
  consultando: 'Consultando el servidor…',
  listo: 'El servidor y la base de datos responden.',
  error: 'El servidor no responde. Revisa que el backend y la base de datos estén encendidos.',
};

export function EstadoServidor() {
  const [estado, setEstado] = useState<keyof typeof MENSAJES>('consultando');

  useEffect(() => {
    fetch('/api/salud')
      .then((respuesta) => setEstado(respuesta.ok ? 'listo' : 'error'))
      .catch(() => setEstado('error'));
  }, []);

  return <p role="status">{MENSAJES[estado]}</p>;
}
