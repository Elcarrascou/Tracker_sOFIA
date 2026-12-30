// Canjea un link de primer acceso: la persona define su usuario y su clave, y queda dentro del equipo.
// Se usa para abrir la primera cuenta administradora (o recuperarla); las demás se crean en Ajustes.
// No exige sesión (quien llega aún no tiene): el permiso es el código, de un solo uso y con vencimiento.
import { claveValida, correoDe, normalizarUsuario, PROBLEMA_CLAVE, PROBLEMA_USUARIO, usuarioValido } from '../_shared/cuenta.ts';
import { atender, base, responder, texto } from '../_shared/http.ts';

const VENCIDO = 'Este link ya se usó o venció. Pide tu usuario y tu clave a quien administra el portal.';

atender('unirse', async (datos) => {
  const codigo = texto(datos.codigo);
  if (!/^[0-9a-f]{64}$/.test(codigo)) return responder(410, { error: VENCIDO });

  const usuario = normalizarUsuario(texto(datos.usuario));
  const clave = texto(datos.clave);
  const valido = usuarioValido(usuario);

  const revision = await base
    .rpc('revisar_invitacion', { p_codigo: codigo, p_correo: valido ? correoDe(usuario) : null })
    .maybeSingle();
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

  if (!valido) return responder(400, { error: PROBLEMA_USUARIO });
  if (!claveValida(clave)) return responder(400, { error: PROBLEMA_CLAVE });
  if (invitada.correo_ocupado) return responder(409, { error: 'Ese usuario ya lo tiene otra persona del equipo.' });

  const existente = invitada.correo_usuario_id ?? invitada.usuario_id;
  const cuenta = { email: correoDe(usuario), password: clave, email_confirm: true };
  const { data, error } = existente
    ? await base.auth.admin.updateUserById(existente, cuenta)
    : await base.auth.admin.createUser(cuenta);
  if (error?.code === 'weak_password') return responder(400, { error: PROBLEMA_CLAVE });
  if (error || !data.user) throw error ?? new Error('Sin cuenta');

  const canje = await base.rpc('canjear_invitacion', { p_codigo: codigo, p_cuenta_id: data.user.id, p_usuario: usuario });
  if (canje.error || canje.data !== true) {
    if (!existente) await base.auth.admin.deleteUser(data.user.id);
    if (canje.error) throw canje.error;
    return responder(410, { error: VENCIDO });
  }
  return responder(200, { nombre: invitada.nombre });
});
