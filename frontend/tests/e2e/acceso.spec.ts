import { expect, test } from '@playwright/test';
import { correoDe, ingresar, leerCorreo, revisarPantalla, vaciarBuzon } from './apoyo';

test('ingresar, corregir un error y salir', async ({ page }) => {
  await page.goto('/mi-cuenta');
  await expect(page).toHaveURL('/ingresar'); // sin sesión no se ve nada más
  await revisarPantalla(page);

  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByLabel('Correo')).toBeFocused();
  await expect(page.getByLabel('Correo')).toHaveAccessibleDescription('Escribe un correo válido.');
  await revisarPantalla(page);

  await ingresar(page, 'dueno', 'equivocada');
  await expect(page.getByText('El correo o la contraseña no son correctos.')).toBeVisible();
  await expect(page.getByLabel('Correo')).toHaveValue(correoDe('dueno')); // no hay que reescribirlo

  await ingresar(page, 'dueno');
  await expect(page.getByRole('heading', { name: 'Mi cuenta' })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('Barbería La Novena');
  await page.goto('/ingresar');
  await expect(page).toHaveURL('/mi-cuenta');
  await revisarPantalla(page);

  await page.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect(page).toHaveURL('/ingresar');
  await page.goBack();
  await expect(page).toHaveURL('/ingresar');
});

test('quien trabaja en varias barberías elige y puede cambiar', async ({ page }) => {
  await ingresar(page, 'varias');
  await expect(page).toHaveURL('/elegir-barberia');
  await revisarPantalla(page);
  await page.getByRole('button', { name: 'Barbería El Poste' }).click();
  await expect(page.getByRole('banner')).toContainText('Barbería El Poste');
  await page.getByRole('link', { name: 'Cambiar de barbería' }).click();
  await page.getByRole('button', { name: 'Barbería La Novena' }).click();
  await expect(page).toHaveURL('/mi-cuenta');
  await expect(page.getByRole('banner')).toContainText('Barbería La Novena');
  await revisarPantalla(page);
});

test('quien no tiene barbería sabe qué hacer', async ({ page }) => {
  await ingresar(page, 'sin-barberia');
  await expect(page.getByRole('heading', { name: 'Todavía no tienes barbería' })).toBeVisible();
  await revisarPantalla(page);
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL('/ingresar');
});

test('recuperar la contraseña con el enlace del correo', async ({ page, request }) => {
  const correo = correoDe('recepcion');
  const nueva = `frase nueva ${test.info().retry}`;
  await vaciarBuzon(request, correo);
  await page.goto('/ingresar');
  await page.getByRole('link', { name: 'Olvidé mi contraseña' }).click();
  // Las dos pantallas tienen un campo "Correo": hay que esperar a la nueva antes de escribir.
  await expect(page.getByRole('heading', { name: 'Olvidé mi contraseña' })).toBeVisible();
  await page.getByLabel('Correo').fill(correo);
  await revisarPantalla(page);
  await page.getByRole('button', { name: 'Enviarme el enlace' }).click();
  await expect(page.getByRole('status')).toContainText(correo);

  const enlace = /http\S+/.exec(await leerCorreo(request, correo))![0];
  await page.goto(enlace);
  await page.getByLabel('Contraseña nueva', { exact: true }).fill('corta');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText('Usa al menos 10 caracteres.')).toBeVisible();
  await revisarPantalla(page);
  await page.getByRole('button', { name: 'Mostrar: Contraseña nueva' }).click();
  await page.getByLabel('Contraseña nueva', { exact: true }).fill(nueva);
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText('Tu contraseña nueva quedó guardada.')).toBeVisible();
  await revisarPantalla(page);

  await ingresar(page, 'recepcion', nueva);
  await expect(page).toHaveURL('/mi-cuenta');

  await page.goto('/'); // el mismo enlace ya no sirve
  await page.goto(enlace);
  await page.getByLabel('Contraseña nueva', { exact: true }).fill('otra frase larga');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText('El enlace venció o ya se usó. Pide uno nuevo.')).toBeVisible();
});

test('un enlace incompleto lo dice', async ({ page }) => {
  await page.goto('/nueva-contrasena');
  await expect(page.getByText('Este enlace está incompleto.')).toBeVisible();
  await revisarPantalla(page);
});

test('mi cuenta: guardar datos y cambiar la contraseña', async ({ page }) => {
  await ingresar(page, 'barbero');
  await page.getByLabel('Teléfono').fill('300 555 0142');
  await page.getByRole('button', { name: 'Guardar datos' }).click();
  await expect(page.getByText('Datos guardados.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Teléfono')).toHaveValue('300 555 0142');

  await page.getByLabel('Contraseña actual', { exact: true }).fill('equivocada');
  await page.getByLabel('Contraseña nueva', { exact: true }).fill('otra frase larga');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByText('No es tu contraseña actual.')).toBeVisible();
  await expect(page.getByLabel('Contraseña actual', { exact: true })).toBeFocused();
  await revisarPantalla(page);
});

test('una dirección que no existe ofrece volver', async ({ page }) => {
  await page.goto('/no-existe');
  await expect(page.getByRole('heading', { name: 'Esta página no existe' })).toBeVisible();
  await revisarPantalla(page);
});
