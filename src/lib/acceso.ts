import { sb } from './supabase';

/** Abre la sesión. Devuelve el problema en palabras simples, o null si resultó. */
export async function entrarCon(correo: string, clave: string): Promise<string | null> {
  const { error } = await sb().auth.signInWithPassword({ email: correo.trim().toLowerCase(), password: clave });
  if (!error) return null;
  if (error.status === 429) return 'Hubo demasiados intentos. Espera un minuto y prueba de nuevo.';
  if (error.code === 'invalid_credentials' || error.code === 'validation_failed') {
    return 'El correo o la clave no coinciden.';
  }
  if (!error.status) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  return 'No se pudo entrar. Inténtalo de nuevo en un momento.';
}
