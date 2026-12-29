import type { NextConfig } from 'next';

const configuracion: NextConfig = {
  transpilePackages: ['@barberia/shared'],
  poweredByHeader: false,
  // El navegador solo habla con este dominio: así las cookies de sesión son de un solo sitio.
  rewrites: () =>
    Promise.resolve([
      {
        source: '/api/:ruta*',
        destination: `${process.env.API_URL ?? 'http://localhost:3001'}/:ruta*`,
      },
    ]),
};

export default configuracion;
