// Prueba de punta a punta la función `usuarios` (cuentas que crea quien administra) contra la base LOCAL.
// Crea personas y cuentas de prueba, y las borra al terminar.
import assert from 'node:assert/strict';
import { entrar, limpiar, llamar, nuevaClave, nuevaMarca, personasQueVe, renovar, sql } from './comun.mjs';

const marca = nuevaMarca();
const [jefa, ana, beto] = sql(
  `insert into public.personas (nombre, rol) values ('Jefa ${marca}', 'admin'), ('Ana ${marca}', 'miembro'), ('Beto ${marca}', 'miembro') returning id`,
).split(/\r?\n/);
const usuario = (nombre) => `${nombre}.${marca}`;
const cuentas = (nombre) => sql(`select count(*) from auth.users where email like '${nombre}%${marca}@%'`);

try {
  const claveJefa = nuevaClave();
  const codigo = sql(`select privado.emitir_invitacion('${jefa}', null)`);
  assert.equal((await llamar('unirse', { codigo, accion: 'entrar', usuario: usuario('jefa'), clave: claveJefa })).estado, 200);
  const admin = (await entrar(usuario('jefa'), claveJefa)).llave;
  const configurar = (cuerpo, llave = admin) => llamar('usuarios', cuerpo, llave);

  // Sin sesión, o con una inventada, no se hace nada.
  const primera = nuevaClave();
  assert.equal((await llamar('usuarios', { persona_id: ana, usuario: usuario('ana'), clave: primera })).estado, 401);
  assert.equal((await configurar({ persona_id: ana, usuario: usuario('ana'), clave: primera }, 'inventada')).estado, 401);

  // Datos incompletos o inválidos.
  assert.equal((await configurar({ usuario: usuario('ana'), clave: primera })).estado, 400);
  assert.equal((await configurar({ persona_id: ana, usuario: 'con espacio', clave: primera })).estado, 400);
  assert.equal((await configurar({ persona_id: ana, usuario: usuario('ana') })).estado, 400, 'una cuenta nueva necesita clave');
  assert.equal((await configurar({ persona_id: ana, usuario: usuario('ana'), clave: 'corta' })).estado, 400);
  assert.equal((await configurar({ persona_id: crypto.randomUUID(), usuario: usuario('ana'), clave: primera })).estado, 404);
  assert.equal(cuentas('ana'), '0');

  // Crear: entra con mayúsculas y tilde, y queda viendo el portal.
  let r = await configurar({ persona_id: ana, usuario: ` ÁNA.${marca} `, clave: primera });
  assert.deepEqual([r.estado, r.usuario], [200, usuario('ana')], JSON.stringify(r));
  const sesionAna = await entrar(usuario('ana'), primera);
  assert.equal(sesionAna.estado, 200);
  assert.ok((await personasQueVe(sesionAna.llave)) > 0);

  // Un miembro no administra cuentas, ni la propia.
  assert.equal((await configurar({ persona_id: beto, usuario: usuario('beto'), clave: nuevaClave() }, sesionAna.llave)).estado, 403);
  assert.equal((await configurar({ persona_id: ana, usuario: usuario('ana'), clave: nuevaClave() }, sesionAna.llave)).estado, 403);

  // Usuario tomado.
  assert.equal((await configurar({ persona_id: beto, usuario: usuario('ana'), clave: nuevaClave() })).estado, 409);
  assert.equal((await entrar(usuario('ana'), primera)).estado, 200, 'la clave de Ana no cambió');

  // Cambiar solo el usuario conserva la clave.
  assert.equal((await configurar({ persona_id: ana, usuario: usuario('anita') })).estado, 200);
  assert.equal((await entrar(usuario('ana'), primera)).estado, 400);
  assert.equal((await entrar(usuario('anita'), primera)).estado, 200);
  assert.equal(cuentas('an'), '1', 'sigue siendo la misma cuenta');

  // Cambiar la clave cierra las sesiones abiertas.
  const segunda = nuevaClave();
  assert.equal((await configurar({ persona_id: ana, usuario: usuario('anita'), clave: segunda })).estado, 200);
  assert.equal((await entrar(usuario('anita'), primera)).estado, 400);
  assert.equal(await renovar(sesionAna.renovar), 400, 'la sesión anterior no se renueva');
  const vigente = await entrar(usuario('anita'), segunda);
  assert.equal(vigente.estado, 200);

  // Archivar quita el acceso, aunque la sesión siga abierta.
  sql(`update public.personas set activo = false where id = '${ana}'`);
  assert.equal(await personasQueVe(vigente.llave), 0);

  // Si la persona se elimina, su usuario se puede volver a usar y su clave antigua deja de servir.
  sql(`delete from public.personas where id = '${ana}'`);
  const tercera = nuevaClave();
  assert.equal((await configurar({ persona_id: beto, usuario: usuario('anita'), clave: tercera })).estado, 200);
  assert.equal((await entrar(usuario('anita'), segunda)).estado, 400);
  assert.equal((await entrar(usuario('anita'), tercera)).estado, 200);
  assert.equal(cuentas('an'), '1');

  // Quien deja de administrar deja de configurar cuentas en el acto.
  sql(`alter table public.personas disable trigger personas_admin; update public.personas set rol = 'miembro' where id = '${jefa}'; alter table public.personas enable trigger personas_admin`);
  assert.equal((await configurar({ persona_id: beto, usuario: usuario('beto') })).estado, 403);

  console.log('Función usuarios: todas las comprobaciones pasaron.');
} finally {
  limpiar(marca);
}
