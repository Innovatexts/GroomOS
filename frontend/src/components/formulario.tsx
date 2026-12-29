'use client';

import {
  createContext,
  use,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import { ErrorApi } from '@/lib/api';

const ErroresDeCampos = createContext<Record<string, string>>({});

const sinCambios = () => () => {};
/** false hasta que la página puede responder: antes, un toque en el botón se perdería. */
const useListo = () =>
  useSyncExternalStore(
    sinCambios,
    () => true,
    () => false,
  );

export function Formulario({
  alEnviar,
  boton,
  suave,
  exito,
  limpiar,
  children,
}: {
  alEnviar: (datos: Record<string, string>) => Promise<void>;
  boton: string;
  suave?: boolean;
  /** Mensaje al terminar, si la persona se queda en la misma pantalla. */
  exito?: string;
  /** Vacía los campos al terminar. */
  limpiar?: boolean;
  children?: ReactNode;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const listo = useListo();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [guardado, setGuardado] = useState(false);

  // Lleva a la persona a lo que debe corregir. El lector de pantalla lo anuncia.
  useEffect(() => {
    if (error) formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [error]);

  async function enviarFormulario(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    const datos = Object.fromEntries(new FormData(evento.currentTarget)) as Record<string, string>;
    setEnviando(true);
    setError(null);
    setGuardado(false);
    try {
      await alEnviar(datos);
      setGuardado(true);
      if (limpiar) formulario.current?.reset();
    } catch (fallo) {
      if (!(fallo instanceof ErrorApi)) throw fallo;
      setError(fallo);
    } finally {
      setEnviando(false);
    }
  }

  return (
    // method="post": si el navegador llegara a enviarlo por su cuenta, los datos no irían en la dirección.
    <form
      ref={formulario}
      method="post"
      noValidate
      onSubmit={(evento) => void enviarFormulario(evento)}
    >
      <ErroresDeCampos value={error?.campos ?? {}}>{children}</ErroresDeCampos>
      <div role="alert">{error && <p className="aviso">{error.message}</p>}</div>
      <button className={suave ? 'boton suave' : 'boton'} disabled={!listo || enviando}>
        {enviando ? 'Un momento…' : boton}
      </button>
      <div role="status">{guardado && exito && <p className="exito">{exito}</p>}</div>
    </form>
  );
}

export function Campo({
  name,
  etiqueta,
  ayuda,
  type = 'text',
  ...atributos
}: Omit<ComponentProps<'input'>, 'name'> & { name: string; etiqueta: string; ayuda?: string }) {
  const id = useId();
  const error = use(ErroresDeCampos)[name];
  const [visible, setVisible] = useState(false);
  const esContrasena = type === 'password';
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {ayuda && <p id={`${id}-ayuda`}>{ayuda}</p>}
      <div className="entrada">
        <input
          {...atributos}
          id={id}
          name={name}
          type={esContrasena && visible ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${ayuda ? `${id}-ayuda` : ''} ${error ? `${id}-error` : ''}`.trim()}
        />
        {esContrasena && (
          <button
            type="button"
            aria-label={`${visible ? 'Ocultar' : 'Mostrar'}: ${etiqueta}`}
            onClick={() => setVisible(!visible)}
          >
            {visible ? 'Ocultar' : 'Mostrar'}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="error">
          {error}
        </p>
      )}
    </div>
  );
}
