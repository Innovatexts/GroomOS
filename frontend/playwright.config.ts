import { defineConfig, devices } from '@playwright/test';

const enCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: enCI,
  retries: enCI ? 1 : 0,
  use: { baseURL: 'http://localhost:3000', locale: 'es-CO', timezoneId: 'America/Bogota' },
  // Primero celular: es como se usa en la barbería.
  projects: [
    { name: 'celular', use: devices['Pixel 7'] },
    { name: 'computador', use: devices['Desktop Chrome'] },
  ],
  webServer: [
    {
      command: 'npm run start -w backend',
      cwd: '..',
      url: 'http://localhost:3001/salud',
      reuseExistingServer: !enCI,
    },
    {
      command: enCI ? 'npm run start' : 'npm run dev',
      url: 'http://localhost:3000',
      reuseExistingServer: !enCI,
    },
  ],
});
