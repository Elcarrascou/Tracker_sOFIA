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

async function llamar<T extends { error?: string }>(funcion: string, cuerpo: object, sesion?: string): Promise<T> {
  try {
    const r = await fetch(`${URL_BASE}/functions/v1/${funcion}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: LLAVE,
        ...(sesion && { authorization: `Bearer ${sesion}` }),
      },
      body: JSON.stringify(cuerpo),
    });
    const datos = (await r.json()) as T;
    if (!r.ok) return { error: datos.error ?? 'No se pudo completar. Inténtalo de nuevo.' } as T;
    return datos;
  } catch {
    return { error: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.' } as T;
  }
}

export interface RespuestaInvitacion {
  nombre?: string;
  tiene_cuenta?: boolean;
  error?: string;
}

/** Función `unirse`: revisa una invitación o la canjea por una cuenta. */
export const llamarUnirse = (cuerpo: Record<string, string>) => llamar<RespuestaInvitacion>('unirse', cuerpo);

/** Función `usuarios`: crea la cuenta de una persona o le cambia el usuario o la clave. Solo para quien administra. */
export async function llamarUsuarios(cuerpo: { persona_id: string; usuario: string; clave?: string }) {
  const { data } = await sb().auth.getSession();
  return llamar<{ usuario?: string; error?: string }>('usuarios', cuerpo, data.session?.access_token);
}
