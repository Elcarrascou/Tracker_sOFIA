import type { Metadata, Viewport } from 'next';
import { Figtree } from 'next/font/google';
import './globals.css';

const fuente = Figtree({ subsets: ['latin'], variable: '--fuente', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Al día', template: '%s · Al día' },
  description: 'Tareas y proyectos del equipo de productos TV.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Al día', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#da291c',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL" className={fuente.variable}>
      <body>{children}</body>
    </html>
  );
}
