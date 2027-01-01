import { esquemaCrearBarberia } from '@barberia/shared';
import { crearBarberia } from '../src/modules/barberia/registro.ts';
import { crearConexion } from '../src/shared/db.ts';
import { ErrorApp } from '../src/shared/errores.ts';
import { abrirConsola, ejecutar, prepararEnvio } from './consola.ts';
import { exigir } from './migraciones.ts';

// Registra una barbería e invita a su dueño (E1-01).
await ejecutar(async () => {
  const { appUrl, enviarCorreo } = prepararEnvio();
  const db = crearConexion(exigir('DATABASE_URL_MIGRACIONES'));
  const consola = abrirConsola();
  const preguntas = {
    nombre: 'Nombre de la barbería: ',
    slug: `Dirección web, que después no se puede cambiar: ${appUrl}/b/`,
    ciudad: 'Ciudad: ',
    dueno: 'Nombre del dueño: ',
    correo: 'Correo del dueño: ',
  };
  const respuestas: Record<string, string> = {};
  try {
    for (;;) {
      const datos = await consola.completar(esquemaCrearBarberia, preguntas, respuestas);
      console.log(`\n${datos.nombre}, ${datos.ciudad}\n${appUrl}/b/${datos.slug}`);
      const confirma = await consola.preguntar(
        `Se invitará a ${datos.dueno} <${datos.correo}>. ¿Crear la barbería? (s/n): `,
      );
      if (!/^s[ií]?$/i.test(confirma.trim())) return console.log('No se creó nada.');
      try {
        await crearBarberia(db, { appUrl, enviarCorreo }, datos);
        return console.log('Listo. El enlace de la invitación vence en 7 días.');
      } catch (error) {
        if (!(error instanceof ErrorApp) || !error.campos) throw error;
        // Se vuelve a preguntar solo lo que hay que corregir.
        for (const [campo, motivo] of Object.entries(error.campos)) {
          console.log(`  ${error.message} ${motivo}`);
          delete respuestas[campo];
        }
      }
    }
  } finally {
    consola.cerrar();
    await db.destroy();
  }
});
