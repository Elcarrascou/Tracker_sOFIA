import { createClient } from 'npm:@supabase/supabase-js@2';

export const cabeceras = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

export const responder = (estado: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: cabeceras });

/** Cliente con permisos de servidor: nunca sale de las funciones Edge. */
export const base = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const texto = (valor: unknown) => (typeof valor === 'string' ? valor : '');

/** Atiende solo POST con un objeto JSON y convierte cualquier falla inesperada en un mensaje simple. */
export function atender(nombre: string, accion: (datos: Record<string, unknown>, peticion: Request) => Promise<Response>) {
  Deno.serve(async (peticion) => {
    if (peticion.method === 'OPTIONS') return new Response('ok', { headers: cabeceras });
    if (peticion.method !== 'POST') return responder(405, { error: 'Método no permitido.' });
    let datos: unknown;
    try {
      datos = await peticion.json();
    } catch {
      return responder(400, { error: 'Solicitud no válida.' });
    }
    if (typeof datos !== 'object' || datos === null) return responder(400, { error: 'Solicitud no válida.' });
    try {
      return await accion(datos as Record<string, unknown>, peticion);
    } catch (error) {
      console.error(nombre, error instanceof Error ? error.message : error);
      return responder(500, { error: 'No se pudo completar. Intenta de nuevo en un momento.' });
    }
  });
}
