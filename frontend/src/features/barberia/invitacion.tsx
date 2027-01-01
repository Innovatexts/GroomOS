'use client';

import { nombrarRoles, type Invitacion } from '@barberia/shared';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Campo, Formulario } from '@/components/formulario';
import { enviar, ErrorApi, irA } from '@/lib/api';
import { useCodigoDelEnlace } from '@/lib/enlace';

export function AceptarInvitacion() {
  const token = useCodigoDelEnlace();
  if (token === null) return <Cargando />;
  if (token === '') {
    return (
      <SinInvitacion>Este enlace está incompleto. Ábrelo de nuevo desde el correo.</SinInvitacion>
    );
  }
  return <ConEnlace key={token} token={token} />;
}

function Cargando() {
  return (
    <>
      <h1>Invitación</h1>
      <p role="status">Un momento…</p>
    </>
  );
}

function SinInvitacion({ children }: { children: ReactNode }) {
  return (
    <>
      <h1>Invitación</h1>
      <p className="aviso" role="alert">
        {children}
      </p>
      <p>
        <Link href="/ingresar">Ir a ingresar</Link>
      </p>
    </>
  );
}

function ConEnlace({ token }: { token: string }) {
  const [invitacion, setInvitacion] = useState<Invitacion | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    enviar<Invitacion>('POST', '/invitaciones/consultar', { token }).then(
      (respuesta) => vigente && setInvitacion(respuesta),
      (fallo: unknown) => vigente && setError(fallo as ErrorApi),
    );
    return () => {
      vigente = false;
    };
  }, [token, intento]);

  if (error) {
    // 404 y 410 son definitivos. Lo demás es la conexión o el servidor, y vale la pena repetir.
    if (error.estado === 404 || error.estado === 410) {
      return <SinInvitacion>{error.message}</SinInvitacion>;
    }
    return (
      <>
        <h1>Invitación</h1>
        <p className="aviso" role="alert">
          {error.message}
        </p>
        <button
          className="boton"
          onClick={() => {
            setError(null);
            setIntento(intento + 1);
          }}
        >
          Intentar de nuevo
        </button>
      </>
    );
  }
  if (!invitacion) return <Cargando />;

  const { barberia, roles, correo, tieneCuenta } = invitacion;
  return (
    <>
      <h1>{barberia} te invita</h1>
      <p>
        Vas a entrar a su equipo como <strong>{nombrarRoles(roles)}</strong>, con el correo{' '}
        <strong>{correo}</strong>.
      </p>
      {tieneCuenta && <p>Ya tienes una cuenta con ese correo: usa tu contraseña de siempre.</p>}
      <Formulario
        boton="Aceptar y entrar"
        alEnviar={async (datos) => {
          await enviar('POST', '/invitaciones/aceptar', { ...datos, token });
          // El dueño empieza por completar los datos de su barbería.
          irA(roles.includes('dueno') ? '/barberia' : '/');
        }}
      >
        {/* Le dice al administrador de contraseñas de qué cuenta se trata. */}
        <input type="hidden" name="correo" value={correo} autoComplete="username" />
        {!tieneCuenta && <Campo name="nombre" etiqueta="Tu nombre" autoComplete="name" />}
        {tieneCuenta ? (
          <Campo
            name="contrasena"
            etiqueta="Contraseña"
            type="password"
            autoComplete="current-password"
          />
        ) : (
          <Campo
            name="contrasena"
            etiqueta="Crea tu contraseña"
            ayuda="10 caracteres o más. Una frase corta es fácil de recordar."
            type="password"
            autoComplete="new-password"
          />
        )}
      </Formulario>
      {tieneCuenta && (
        <p>
          <Link href="/olvide-mi-contrasena">Olvidé mi contraseña</Link>
        </p>
      )}
    </>
  );
}
