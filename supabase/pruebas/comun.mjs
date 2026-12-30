// Lo que comparten las pruebas de las funciones Edge contra la base LOCAL (npm run db:local).
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const API = 'http://127.0.0.1:54321';
const CLAVE_PUBLICA = process.env.CLAVE_PUBLICA_LOCAL ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

export const sql = (texto) =>
  execFileSync('docker', ['exec', '-i', 'supabase_db_tracker-sofia', 'psql', '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: texto, encoding: 'utf8' }).trim();

export const llamar = async (funcion, cuerpo, llave) => {
  const r = await fetch(`${API}/functions/v1/${funcion}`, {
    method: 'POST',
    headers: { apikey: CLAVE_PUBLICA, 'content-type': 'application/json', ...(llave && { authorization: `Bearer ${llave}` }) },
    body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
  return { estado: r.status, ...(await r.json()) };
};

/** Entra con usuario y clave, igual que el portal. */
export const entrar = async (usuario, clave) => {
  const r = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: CLAVE_PUBLICA, 'content-type': 'application/json' },
    body: JSON.stringify({ email: `${usuario}@usuarios.tracker-sofia.invalid`, password: clave }),
  });
  const datos = await r.json();
  return { estado: r.status, llave: datos.access_token, renovar: datos.refresh_token };
};

export const renovar = async (refresh_token) =>
  (await fetch(`${API}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: CLAVE_PUBLICA, 'content-type': 'application/json' },
    body: JSON.stringify({ refresh_token }),
  })).status;

/** Personas que ve una sesión: 0 significa que no tiene acceso al portal. */
export const personasQueVe = async (llave) => {
  const r = await fetch(`${API}/rest/v1/personas?select=id`, { headers: { apikey: CLAVE_PUBLICA, authorization: `Bearer ${llave}` } });
  return (await r.json()).length;
};

export const nuevaMarca = () => randomBytes(4).toString('hex');
export const nuevaClave = () => randomBytes(12).toString('base64url');
export const limpiar = (marca) =>
  sql(`update public.personas set activo = false, rol = 'miembro' where nombre like '% ${marca}' and rol <> 'admin';
    alter table public.personas disable trigger personas_admin;
    delete from public.personas where nombre like '% ${marca}';
    alter table public.personas enable trigger personas_admin;
    delete from auth.users where email like '%${marca}@usuarios.tracker-sofia.invalid'`);
