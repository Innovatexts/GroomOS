import { EstadoServidor } from './estado-servidor';

// Página provisional: comprueba que las piezas se hablan. La Etapa 1 la reemplaza por el ingreso.
export default function Inicio() {
  return (
    <main>
      <h1>Software para barberías</h1>
      <EstadoServidor />
    </main>
  );
}
