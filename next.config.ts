import type { NextConfig } from 'next';

const enDesarrollo = process.env.NODE_ENV === 'development';
const urlSupabase = process.env.NEXT_PUBLIC_SUPABASE_URL;

if (!urlSupabase || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    'Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copia .env.example a .env.development.local (local) o defínelas en Vercel.',
  );
}

const origen = new URL(urlSupabase).origin;
const origenTiempoReal = origen.replace(/^http/, 'ws');

const politicaContenido = [
  "default-src 'self'",
  // Next incrusta scripts de arranque en páginas estáticas; eval solo se usa en desarrollo.
  `script-src 'self' 'unsafe-inline'${enDesarrollo ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${origen} ${origenTiempoReal}${enDesarrollo ? ' ws://localhost:3100' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: politicaContenido },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
