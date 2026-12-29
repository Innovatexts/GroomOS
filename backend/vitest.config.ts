import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('../.env')) process.loadEnvFile('../.env');

export default defineConfig({
  test: {
    globalSetup: './tests/preparar.ts',
    // Usan una base real: en un equipo ocupado pueden pasar de los 5 s que da Vitest.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
