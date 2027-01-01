import { expect, test } from '@playwright/test';
import { ingresar, registrarBarberia, revisarPantalla } from './apoyo';

const CLAVE = 'una frase para entrar';

test('el dueño acepta la invitación, entra y completa los datos de su barbería', async ({
  page,
}) => {
  const { correo, enlace } = await registrarBarberia('Barbería La Once');
  await page.goto(enlace);
  await expect(page.getByRole('heading', { name: 'Barbería La Once te invita' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(`como dueño, con el correo ${correo}`);
  await revisarPantalla(page);

  await page.getByLabel('Crea tu contraseña', { exact: true }).fill('corta');
  await page.getByRole('button', { name: 'Aceptar y entrar' }).click();
  await expect(page.getByText('Completa este campo.')).toBeVisible();
  await expect(page.getByText('Usa al menos 10 caracteres.')).toBeVisible();
  await expect(page.getByLabel('Tu nombre')).toBeFocused();
  await revisarPantalla(page);

  await page.getByLabel('Tu nombre').fill('Camila Ríos');
  await page.getByLabel('Crea tu contraseña', { exact: true }).fill(CLAVE);
  await page.getByRole('button', { name: 'Aceptar y entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Datos de la barbería' })).toBeVisible();
  await expect(page.getByLabel('Ciudad')).toHaveValue('Medellín');

  await page.getByLabel('NIT').fill('12');
  await page.getByRole('button', { name: 'Guardar datos' }).click();
  await expect(page.getByLabel('NIT')).toBeFocused();
  await expect(page.getByText('Escribe solo el número')).toBeVisible();
  await revisarPantalla(page);
  await page.getByLabel('NIT').fill('900.123.456-7');
  await page.getByLabel('Nombre').fill('Barbería La Doce');
  await page.getByLabel('Dirección').fill('Calle 10 # 43-20');
  await page.getByRole('button', { name: 'Guardar datos' }).click();
  await expect(page.getByText('Datos guardados.')).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('Barbería La Doce');
  await page.reload();
  await expect(page.getByLabel('NIT')).toHaveValue('900123456-7');
  await expect(page.getByLabel('Dirección')).toHaveValue('Calle 10 # 43-20');
  await revisarPantalla(page);

  await page.goto('/'); // el mismo enlace ya no sirve
  await page.goto(enlace);
  await expect(page.getByText('Esta invitación ya se usó.')).toBeVisible();
  await revisarPantalla(page);
});

test('quien ya tiene cuenta acepta con su contraseña de siempre', async ({ page }) => {
  const primera = await registrarBarberia('Barbería Primera');
  await page.goto(primera.enlace);
  await page.getByLabel('Tu nombre').fill('Andrés Peña');
  await page.getByLabel('Crea tu contraseña', { exact: true }).fill(CLAVE);
  await page.getByRole('button', { name: 'Aceptar y entrar' }).click();
  await expect(page.getByRole('banner')).toContainText('Barbería Primera');

  const segunda = await registrarBarberia('Barbería Segunda', primera.correo);
  await page.goto(segunda.enlace);
  await expect(page.getByText('usa tu contraseña de siempre')).toBeVisible();
  await expect(page.getByLabel('Tu nombre')).toHaveCount(0);
  await revisarPantalla(page);
  await page.getByLabel('Contraseña', { exact: true }).fill('equivocada');
  await page.getByRole('button', { name: 'Aceptar y entrar' }).click();
  await expect(page.getByText('No es la contraseña de tu cuenta.')).toBeVisible();
  await page.getByLabel('Contraseña', { exact: true }).fill(CLAVE);
  await page.getByRole('button', { name: 'Aceptar y entrar' }).click();
  await expect(page.getByRole('banner')).toContainText('Barbería Segunda');
  await expect(page.getByRole('link', { name: 'Cambiar de barbería' })).toBeVisible();
  await revisarPantalla(page);
});

test('una invitación incompleta o sin conexión dice qué hacer', async ({ page }) => {
  await page.goto('/invitacion');
  await expect(page.getByText('Este enlace está incompleto.')).toBeVisible();
  await revisarPantalla(page);

  const { enlace } = await registrarBarberia('Barbería Lejana');
  await page.route('**/api/invitaciones/consultar', (ruta) => ruta.abort());
  await page.goto('/ingresar');
  await page.goto(enlace);
  await expect(page.getByText('No hay conexión.')).toBeVisible();
  await revisarPantalla(page);
  await page.unroute('**/api/invitaciones/consultar');
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(page.getByRole('heading', { name: 'Barbería Lejana te invita' })).toBeVisible();
});

test('quien no es dueño no ve la pantalla de datos de la barbería', async ({ page }) => {
  await ingresar(page, 'barbero');
  await expect(page.getByRole('heading', { name: 'Mi cuenta' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Barbería', exact: true })).toHaveCount(0);
  await page.goto('/barberia');
  await expect(page.getByRole('heading', { name: 'Esta página no existe' })).toBeVisible();
});
