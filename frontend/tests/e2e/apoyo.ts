import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { CLAVE_EJEMPLO } from '../../../backend/scripts/ejemplo.ts';
import { urlsDe } from '../../../backend/scripts/migraciones.ts';
import { crearBarberia } from '../../../backend/src/modules/barberia/registro.ts';
import { crearConexion } from '../../../backend/src/shared/db.ts';

const BUZON = 'http://localhost:8025/api/v1';

/** Cada tamaño de pantalla tiene sus cuentas: las pruebas corren a la vez. */
export const correoDe = (cuenta: string) => `${cuenta}@${test.info().project.name}.test`;

export async function ingresar(page: Page, cuenta: string, contrasena = CLAVE_EJEMPLO) {
  await page.goto('/ingresar');
  await page.getByLabel('Correo').fill(correoDe(cuenta));
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

const busqueda = (correo: string) =>
  `${BUZON}/search?query=${encodeURIComponent(`to:"${correo}"`)}`;

export const vaciarBuzon = (request: APIRequestContext, correo: string) =>
  request.delete(busqueda(correo));

export async function leerCorreo(request: APIRequestContext, correo: string): Promise<string> {
  let id: string | undefined;
  await expect(async () => {
    const { messages } = (await (await request.get(busqueda(correo))).json()) as {
      messages: { ID: string }[];
    };
    id = messages[0]?.ID;
    expect(id).toBeTruthy();
  }).toPass({ timeout: 10_000 });
  const mensaje = await request.get(`${BUZON}/message/${id}`);
  return ((await mensaje.json()) as { Text: string }).Text;
}

/** Accesible (WCAG AA) y sin desbordarse, desde 360 px de ancho. */
export async function revisarPantalla(page: Page) {
  if (test.info().project.name === 'celular')
    await page.setViewportSize({ width: 360, height: 740 });
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBe(0);
}

/** Registra una barbería como lo hace el equipo y devuelve el enlace de la invitación. */
export async function registrarBarberia(nombre: string, correo = `${randomUUID()}@ejemplo.test`) {
  const db = crearConexion(urlsDe('barberia_e2e').dueno);
  let enlace = '';
  await crearBarberia(
    db,
    {
      appUrl: test.info().project.use.baseURL!,
      enviarCorreo: ({ texto }) => Promise.resolve(void (enlace = /http\S+/.exec(texto)![0])),
    },
    { nombre, slug: randomUUID(), ciudad: 'Medellín', dueno: 'Camila', correo },
  );
  await db.destroy();
  return { correo, enlace };
}
