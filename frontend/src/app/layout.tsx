import type { Metadata, Viewport } from 'next';
import { Sofia_Sans, Sofia_Sans_Extra_Condensed } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const texto = Sofia_Sans({ subsets: ['latin'], variable: '--fuente-texto' });
const titulos = Sofia_Sans_Extra_Condensed({
  subsets: ['latin'],
  weight: '800',
  variable: '--fuente-titulos',
});

export const metadata: Metadata = {
  title: { default: 'GroomOS', template: '%s | GroomOS' },
  description: 'Agenda, fila y caja para barberías',
};

export const viewport: Viewport = { themeColor: '#eef3f4' };

export default function DisenoRaiz({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" className={`${texto.variable} ${titulos.variable}`}>
      <body>{children}</body>
    </html>
  );
}
