import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

if (existsSync('../.env')) process.loadEnvFile('../.env');
const enCI = Boolean(process.env.CI);
const APP_URL = 'http://localhost:3100';
const API_URL = 'http://localhost:3101';

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: enCI,
  retries: enCI ? 1 : 0,
  use: {
    baseURL: APP_URL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
  },
  // Primero celular: es como se usa en la barbería.
  projects: [
    { name: 'celular', use: devices['Pixel 7'] },
    { name: 'computador', use: devices['Desktop Chrome'] },
  ],
  // Con puertos y base propios: se pueden correr mientras "npm run dev" está encendido
  // y nunca tocan los datos de desarrollo. Se prueba la versión compilada, como en producción.
  webServer: [
    {
      command: 'npm run start:e2e -w backend',
      cwd: '..',
      env: { PORT: '3101', APP_URL },
      url: `${API_URL}/salud`,
    },
    {
      command: 'npm run build && npm run start -- -p 3100',
      env: { API_URL },
      url: `${APP_URL}/ingresar`,
      timeout: 180_000,
    },
  ],
});
