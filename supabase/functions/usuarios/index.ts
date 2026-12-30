// Crea o cambia la cuenta (usuario y clave) de una persona del equipo.
// Solo para quien administra: aquí se comprueba la sesión y en la base, que esa persona administre.
import { claveValida, correoDe, normalizarUsuario, PROBLEMA_CLAVE, PROBLEMA_USUARIO, usuarioValido } from '../_shared/cuenta.ts';
import { atender, base, responder, texto } from '../_shared/http.ts';

const OCUPADO = 'Ese usuario ya lo tiene otra persona del equipo.';

atender('usuarios', async (datos, peticion) => {
  const llave = (peticion.headers.get('authorization') ?? '').replace(/^bearer\s+/i, '');
  const sesion = llave ? await base.auth.getUser(llave) : null;
  const solicitante = sesion?.data.user?.id;
  if (!solicitante) return responder(401, { error: 'Tu sesión terminó. Vuelve a entrar.' });

  const persona = texto(datos.persona_id);
  const usuario = normalizarUsuario(texto(datos.usuario));
  const clave = texto(datos.clave);
  if (!/^[0-9a-f-]{36}$/i.test(persona)) return responder(400, { error: 'Solicitud no válida.' });
  if (!usuarioValido(usuario)) return responder(400, { error: PROBLEMA_USUARIO });
  if (clave && !claveValida(clave)) return responder(400, { error: PROBLEMA_CLAVE });

  const correo = correoDe(usuario);
  const revision = await base
    .rpc('revisar_cuenta', { p_solicitante: solicitante, p_persona_id: persona, p_usuario: usuario, p_correo: correo })
    .maybeSingle();
  if (revision.error?.code === '42501') return responder(403, { error: revision.error.message });
  if (revision.error) throw revision.error;
  const actual = revision.data as {
    cuenta_id: string | null;
    correo_actual: string | null;
    ocupado: boolean;
    cuenta_suelta_id: string | null;
  } | null;
  if (!actual) return responder(404, { error: 'Esa persona ya no está en el equipo.' });
  if (actual.ocupado) return responder(409, { error: OCUPADO });
  if (!actual.cuenta_id && !clave) return responder(400, { error: PROBLEMA_CLAVE });

  // Una cuenta con ese usuario que no es de nadie: quedó de alguien que se eliminó.
  if (actual.cuenta_suelta_id) {
    const { error } = await base.auth.admin.deleteUser(actual.cuenta_suelta_id);
    if (error) throw error;
  }

  const cambios = { email: correo, email_confirm: true, ...(clave && { password: clave }) };
  const { data, error } = actual.cuenta_id
    ? await base.auth.admin.updateUserById(actual.cuenta_id, cambios)
    : await base.auth.admin.createUser(cambios);
  if (error?.code === 'weak_password') return responder(400, { error: PROBLEMA_CLAVE });
  if (error?.code === 'email_exists') return responder(409, { error: OCUPADO });
  if (error || !data.user) throw error ?? new Error('Sin cuenta');

  const vinculo = await base.rpc('vincular_cuenta', {
    p_solicitante: solicitante,
    p_persona_id: persona,
    p_cuenta_id: data.user.id,
    p_usuario: usuario,
  });
  if (vinculo.error || vinculo.data !== true) {
    // Sin el vínculo la cuenta no sirve: se deja todo como estaba.
    if (!actual.cuenta_id) await base.auth.admin.deleteUser(data.user.id);
    else if (actual.correo_actual) await base.auth.admin.updateUserById(actual.cuenta_id, { email: actual.correo_actual, email_confirm: true });
    if (vinculo.error?.code === '23505') return responder(409, { error: OCUPADO });
    if (vinculo.error) throw vinculo.error;
    return responder(404, { error: 'Esa persona ya no está en el equipo.' });
  }
  return responder(200, { usuario });
});
