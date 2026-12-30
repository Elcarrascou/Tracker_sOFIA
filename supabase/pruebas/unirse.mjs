// Prueba de punta a punta la función `unirse` (link de primer acceso) contra la base LOCAL.
// Crea personas y cuentas de prueba, y las borra al terminar.
import assert from 'node:assert/strict';
import { entrar, limpiar, llamar, nuevaClave, nuevaMarca, sql } from './comun.mjs';

const marca = nuevaMarca();
const unirse = (cuerpo) => llamar('unirse', cuerpo);
const [ana, beto] = sql(`insert into public.personas (nombre) values ('Ana ${marca}'), ('Beto ${marca}') returning id`).split(/\r?\n/);
const invitar = (id) => sql(`select privado.emitir_invitacion('${id}', null)`);
const usuario = `ana.${marca}`;

try {
  assert.equal((await unirse('esto no es json')).estado, 400);
  assert.equal((await unirse('null')).estado, 400);
  assert.equal((await unirse({ codigo: 'x' })).estado, 410);
  assert.equal((await unirse({ codigo: 'a'.repeat(64) })).estado, 410);

  let codigo = invitar(ana);
  let r = await unirse({ codigo });
  assert.deepEqual([r.estado, r.nombre, r.tiene_cuenta], [200, `Ana ${marca}`, false]);
  assert.equal((await unirse({ codigo, accion: 'entrar', usuario: 'con espacio', clave: nuevaClave() })).estado, 400);
  assert.equal((await unirse({ codigo, accion: 'entrar', usuario, clave: 'corta' })).estado, 400);

  const primera = nuevaClave();
  r = await unirse({ codigo, accion: 'entrar', usuario: ` ÁNA.${marca} `, clave: primera });
  assert.equal(r.estado, 200, JSON.stringify(r));
  assert.equal((await entrar(usuario, primera)).estado, 200);
  assert.equal(sql(`select usuario from public.personas where id = '${ana}'`), usuario);
  assert.equal((await unirse({ codigo, accion: 'entrar', usuario, clave: nuevaClave() })).estado, 410, 'el código sirve una sola vez');

  // Un segundo link sirve para recuperar la entrada, sin duplicar la cuenta.
  codigo = invitar(ana);
  assert.equal((await unirse({ codigo })).tiene_cuenta, true);
  const segunda = nuevaClave();
  assert.equal((await unirse({ codigo, accion: 'entrar', usuario, clave: segunda })).estado, 200);
  assert.equal((await entrar(usuario, segunda)).estado, 200);
  assert.equal((await entrar(usuario, primera)).estado, 400);

  // Otra persona no puede quedarse con una cuenta que ya tiene dueña.
  codigo = invitar(beto);
  assert.equal((await unirse({ codigo, accion: 'entrar', usuario, clave: nuevaClave() })).estado, 409);
  assert.equal((await entrar(usuario, segunda)).estado, 200, 'la clave de Ana no cambió');

  // Dos canjes simultáneos: solo uno entra y no quedan cuentas huérfanas.
  const pares = await Promise.all([1, 2].map((n) => unirse({ codigo, accion: 'entrar', usuario: `beto${n}.${marca}`, clave: nuevaClave() })));
  assert.deepEqual(pares.map((p) => p.estado).sort(), [200, 410]);
  assert.equal(sql(`select count(*) from auth.users where email like 'beto%.${marca}@%'`), '1');

  console.log('Función unirse: todas las comprobaciones pasaron.');
} finally {
  limpiar(marca);
}
