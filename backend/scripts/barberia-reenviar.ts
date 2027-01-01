import { esquemaCrearBarberia } from '@barberia/shared';
import { reenviarInvitacionDelDueno } from '../src/modules/barberia/registro.ts';
import { crearConexion } from '../src/shared/db.ts';
import { abrirConsola, ejecutar, prepararEnvio } from './consola.ts';

// Envía otra vez la invitación del dueño: si venció o si el correo quedó mal escrito.
await ejecutar(async () => {
  const { appUrl, enviarCorreo, urlApp } = prepararEnvio();
  const db = crearConexion(urlApp);
  const consola = abrirConsola();
  try {
    const datos = await consola.completar(esquemaCrearBarberia.pick({ slug: true, correo: true }), {
      slug: `Dirección web: ${appUrl}/b/`,
      correo: 'Correo del dueño: ',
    });
    await reenviarInvitacionDelDueno(db, { appUrl, enviarCorreo }, datos);
    console.log(`Enviada a ${datos.correo}. El enlace anterior ya no sirve.`);
  } finally {
    consola.cerrar();
    await db.destroy();
  }
});
