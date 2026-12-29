import { expect, test } from '@playwright/test';

test('la página habla con el backend y la base de datos', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('El servidor y la base de datos responden.');
});

test('la página no se desborda a lo ancho', async ({ page }) => {
  await page.goto('/');
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBe(0);
});
