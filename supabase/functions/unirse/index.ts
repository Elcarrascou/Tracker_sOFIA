// Canjea una invitación: la persona elige su correo y su clave, y queda dentro del equipo.
// No exige sesión (quien llega aún no tiene): el permiso es el código, de un solo uso y con vencimiento.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cabeceras = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

const responder = (estado: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: cabeceras });

const VENCIDO = 'Este enlace ya se usó o venció. Pide uno nuevo a quien administra el equipo.';

const base = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (peticion) => {
  if (peticion.method === 'OPTIONS') return new Response('ok', { headers: cabeceras });
  if (peticion.method !== 'POST') return responder(405, { error: 'Método no permitido.' });

  let datos: Record<string, unknown>;
  try {
    datos = await peticion.json();
  } catch {
    return responder(400, { error: 'Solicitud no válida.' });
  }

  const codigo = typeof datos?.codigo === 'string' ? datos.codigo : '';
  if (!/^[0-9a-f]{64}$/.test(codigo)) return responder(410, { error: VENCIDO });

  const correo = typeof datos.correo === 'string' ? datos.correo.trim().toLowerCase() : '';
  const clave = typeof datos.clave === 'string' ? datos.clave : '';

  try {
    const revision = await base.rpc('revisar_invitacion', { p_codigo: codigo, p_correo: correo || null }).maybeSingle();
    if (revision.error) throw revision.error;
    const invitada = revision.data as {
      nombre: string;
      usuario_id: string | null;
      correo_usuario_id: string | null;
      correo_ocupado: boolean;
    } | null;
    if (!invitada) return responder(410, { error: VENCIDO });

    if (datos.accion !== 'entrar') {
      return responder(200, { nombre: invitada.nombre, tiene_cuenta: invitada.usuario_id !== null });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 254) {
      return responder(400, { error: 'Revisa el correo.' });
    }
    if (clave.length < 8 || clave.length > 72) {
      return responder(400, { error: 'La clave debe tener entre 8 y 72 caracteres.' });
    }
    if (invitada.correo_ocupado) return responder(409, { error: 'Ese correo ya lo usa otra persona del equipo.' });

    const existente = invitada.correo_usuario_id ?? invitada.usuario_id;
    const cuenta = { email: correo, password: clave, email_confirm: true };
    const { data, error } = existente
      ? await base.auth.admin.updateUserById(existente, cuenta)
      : await base.auth.admin.createUser(cuenta);
    if (error || !data.user) {
      if (error?.code === 'weak_password') return responder(400, { error: 'Esa clave es muy fácil de adivinar. Prueba con otra.' });
      throw error ?? new Error('Sin usuario');
    }

    const canje = await base.rpc('canjear_invitacion', { p_codigo: codigo, p_usuario_id: data.user.id });
    if (canje.error || canje.data !== true) {
      if (!existente) await base.auth.admin.deleteUser(data.user.id);
      if (canje.error) throw canje.error;
      return responder(410, { error: VENCIDO });
    }
    return responder(200, { nombre: invitada.nombre });
  } catch (error) {
    console.error('unirse', error instanceof Error ? error.message : error);
    return responder(500, { error: 'No se pudo completar. Intenta de nuevo en un momento.' });
  }
});
