// Prueba de punta a punta la función `unirse` contra la base LOCAL (npm run db:local).
// Crea personas y cuentas de prueba, y las borra al terminar.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const API = 'http://127.0.0.1:54321';
const CLAVE_PUBLICA = process.env.CLAVE_PUBLICA_LOCAL ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const sql = (texto) =>
  execFileSync('docker', ['exec', '-i', 'supabase_db_tracker-sofia', 'psql', '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: texto, encoding: 'utf8' }).trim();
const unirse = async (cuerpo) => {
  const r = await fetch(`${API}/functions/v1/unirse`, {
    method: 'POST',
    headers: { apikey: CLAVE_PUBLICA, 'content-type': 'application/json' },
    body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
  return { estado: r.status, ...(await r.json()) };
};
const entrar = async (correo, clave) =>
  (await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: CLAVE_PUBLICA, 'content-type': 'application/json' },
    body: JSON.stringify({ email: correo, password: clave }),
  })).status;

const marca = randomBytes(4).toString('hex');
const nueva = () => randomBytes(12).toString('base64url');
const [ana, beto] = sql(`insert into public.personas (nombre) values ('Ana ${marca}'), ('Beto ${marca}') returning id`).split(/\r?\n/);
const invitar = (id) => sql(`select privado.emitir_invitacion('${id}', null)`);
const correo = `ana.${marca}@prueba.test`;

try {
  assert.equal((await unirse('esto no es json')).estado, 400);
  assert.equal((await unirse({ codigo: 'x' })).estado, 410);
  assert.equal((await unirse({ codigo: 'a'.repeat(64) })).estado, 410);

  let codigo = invitar(ana);
  let r = await unirse({ codigo });
  assert.deepEqual([r.estado, r.nombre, r.tiene_cuenta], [200, `Ana ${marca}`, false]);
  assert.equal((await unirse({ codigo, accion: 'entrar', correo: 'sin-arroba', clave: nueva() })).estado, 400);
  assert.equal((await unirse({ codigo, accion: 'entrar', correo, clave: 'corta' })).estado, 400);

  const primera = nueva();
  r = await unirse({ codigo, accion: 'entrar', correo: ` ${correo.toUpperCase()} `, clave: primera });
  assert.equal(r.estado, 200, JSON.stringify(r));
  assert.equal(await entrar(correo, primera), 200);
  assert.equal((await unirse({ codigo, accion: 'entrar', correo, clave: nueva() })).estado, 410, 'el código sirve una sola vez');

  // Un segundo enlace sirve para cambiar la clave olvidada, sin duplicar la cuenta.
  codigo = invitar(ana);
  assert.equal((await unirse({ codigo })).tiene_cuenta, true);
  const segunda = nueva();
  assert.equal((await unirse({ codigo, accion: 'entrar', correo, clave: segunda })).estado, 200);
  assert.equal(await entrar(correo, segunda), 200);
  assert.equal(await entrar(correo, primera), 400);

  // Otra persona no puede quedarse con una cuenta que ya tiene dueña.
  codigo = invitar(beto);
  assert.equal((await unirse({ codigo, accion: 'entrar', correo, clave: nueva() })).estado, 409);
  assert.equal(await entrar(correo, segunda), 200, 'la clave de Ana no cambió');

  // Dos canjes simultáneos: solo uno entra y no quedan cuentas huérfanas.
  const pares = await Promise.all([1, 2].map((n) => unirse({ codigo, accion: 'entrar', correo: `beto${n}.${marca}@prueba.test`, clave: nueva() })));
  assert.deepEqual(pares.map((p) => p.estado).sort(), [200, 410]);
  assert.equal(sql(`select count(*) from auth.users where email like 'beto%.${marca}@prueba.test'`), '1');

  console.log('Función unirse: todas las comprobaciones pasaron.');
} finally {
  sql(`delete from public.personas where nombre like '% ${marca}'; delete from auth.users where email like '%.${marca}@prueba.test'`);
}
