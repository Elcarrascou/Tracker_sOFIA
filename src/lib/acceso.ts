import { correoDe, normalizarUsuario } from './cuenta';
import { sb } from './supabase';

/** Abre la sesión. Devuelve el problema en palabras simples, o null si resultó. */
export async function entrarCon(usuario: string, clave: string): Promise<string | null> {
  const { error } = await sb().auth.signInWithPassword({ email: correoDe(normalizarUsuario(usuario)), password: clave });
  if (!error) return null;
  if (error.status === 429) return 'Hubo demasiados intentos. Espera un minuto y prueba de nuevo.';
  if (error.code === 'invalid_credentials' || error.code === 'validation_failed') {
    return 'El usuario o la clave no coinciden.';
  }
  if (!error.status) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  return 'No se pudo entrar. Inténtalo de nuevo en un momento.';
}
