import type { NextConfig } from 'next';

const enDesarrollo = process.env.NODE_ENV === 'development';

const politicaDeContenido = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${enDesarrollo ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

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
  headers: () =>
    Promise.resolve([
      {
        source: '/((?!api/).*)', // la API pone las suyas
        headers: [
          { key: 'Content-Security-Policy', value: politicaDeContenido },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ]),
};

export default configuracion;
