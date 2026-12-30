import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Al día · Productos TV',
    short_name: 'Al día',
    description: 'Tareas y proyectos del equipo de productos TV.',
    lang: 'es-CL',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#da291c',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
