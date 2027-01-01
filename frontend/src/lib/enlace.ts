'use client';

import { useSyncExternalStore } from 'react';

function alCambiar(avisar: () => void) {
  window.addEventListener('hashchange', avisar);
  return () => window.removeEventListener('hashchange', avisar);
}

/**
 * Código de un enlace enviado por correo. Viene después de "#", que el navegador no envía
 * a ningún servidor. Es null mientras carga la página y '' si el enlace llegó incompleto.
 */
export const useCodigoDelEnlace = () =>
  useSyncExternalStore(
    alCambiar,
    () => window.location.hash.slice(1),
    () => null,
  );
