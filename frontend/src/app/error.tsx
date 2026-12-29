'use client';

export default function ErrorDePagina({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="angosto">
      <h1>No pudimos cargar esta página</h1>
      <p>Puede ser la conexión o el servidor. Espera un momento e inténtalo de nuevo.</p>
      <button className="boton" onClick={() => retry()}>
        Intentar de nuevo
      </button>
    </main>
  );
}
