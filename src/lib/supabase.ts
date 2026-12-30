import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const LLAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

let cliente: SupabaseClient | null = null;

/** Se crea al primer uso, siempre en el navegador: las páginas se generan sin tocar la base. */
export function sb(): SupabaseClient {
  return (cliente ??= createClient(URL_BASE, LLAVE, {
    auth: { storageKey: 'al-dia:sesion', detectSessionInUrl: false },
  }));
}

export interface RespuestaInvitacion {
  nombre?: string;
  tiene_cuenta?: boolean;
  error?: string;
}

/** Función `unirse`: revisa una invitación o la canjea por una cuenta. */
export async function llamarUnirse(cuerpo: Record<string, string>): Promise<RespuestaInvitacion> {
  try {
    const r = await fetch(`${URL_BASE}/functions/v1/unirse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: LLAVE },
      body: JSON.stringify(cuerpo),
    });
    const datos = (await r.json()) as RespuestaInvitacion;
    if (!r.ok) return { error: datos.error ?? 'No se pudo completar. Inténtalo de nuevo.' };
    return datos;
  } catch {
    return { error: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.' };
  }
}
