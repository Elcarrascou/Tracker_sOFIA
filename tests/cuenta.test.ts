import { describe, expect, it } from 'vitest';
import { claveFacil, claveValida, correoDe, normalizarUsuario, sugerirClave, sugerirUsuario, usuarioValido } from '../src/lib/cuenta';

describe('usuario', () => {
  it('es el mismo con mayúsculas, tildes o espacios alrededor', () => {
    expect(['Sofía', 'SOFIA', ' sofia '].map(normalizarUsuario)).toEqual(['sofia', 'sofia', 'sofia']);
    expect(normalizarUsuario('Núñez')).toBe('nunez');
  });

  it('admite letras, números y separadores entre medio', () => {
    for (const bueno of ['sofia', 'sofia.ruz', 'ana_2', 'ti-tv', '12']) expect(usuarioValido(bueno), bueno).toBe(true);
    for (const malo of ['', 'a', 'sofia ruz', '.sofia', 'sofia.', 'so..fia', 'sofia@claro', 'x'.repeat(31)])
      expect(usuarioValido(malo), malo).toBe(false);
  });

  it('se traduce a una dirección que no recibe correo', () => {
    expect(correoDe('sofia')).toMatch(/^sofia@.+\.invalid$/);
  });

  it('se propone desde el nombre y evita los que ya están tomados', () => {
    expect(sugerirUsuario('Sofía Ruz')).toBe('sofia');
    expect(sugerirUsuario('Sofía Ruz', ['sofia'])).toBe('sofia.ruz');
    expect(sugerirUsuario('Sofía Ruz', ['sofia', 'sofia.ruz'])).toBe('sofia2');
    expect(sugerirUsuario('Sofía', ['sofia', 'sofia2'])).toBe('sofia3');
    expect(sugerirUsuario('  ')).toBe('');
  });

  it('propone siempre uno válido, aunque el nombre sea raro', () => {
    for (const nombre of ['A', "D'Angelo Pérez", 'María-José', 'Maximiliana'.repeat(5), '¡Hola!', 'J. R.']) {
      expect(usuarioValido(sugerirUsuario(nombre)), nombre).toBe(true);
      expect(usuarioValido(sugerirUsuario(nombre, [sugerirUsuario(nombre)])), nombre).toBe(true);
    }
  });
});

describe('clave', () => {
  it('exige entre 6 y 72 caracteres', () => {
    expect([5, 6, 72, 73].map((n) => claveValida('x'.repeat(n)))).toEqual([false, true, true, false]);
  });

  it('se sugiere sin caracteres que se confundan y nunca es fácil', () => {
    const sugeridas = Array.from({ length: 200 }, sugerirClave);
    for (const clave of sugeridas) {
      expect(clave).toMatch(/^[a-hjkmnp-z]{4}-[a-hjkmnp-z]{4}-[2-9]{2}$/);
      expect(claveValida(clave)).toBe(true);
    }
    expect(new Set(sugeridas).size).toBe(200);
  });

  it('avisa de las que se adivinan primero', () => {
    for (const facil of ['123456', '987654', '20261230', 'aaaaaa', 'abcdef', 'clave2026', 'Claro.2026'])
      expect(claveFacil(facil), facil).toBe(true);
    expect(claveFacil('sofia2026', 'sofia')).toBe(true);
    expect(claveFacil('RUZ-tv-99', 'sofia', 'Sofía Ruz')).toBe(true);
    expect(claveFacil('mesa-lluvia-47', 'sofia', 'Sofía Ruz')).toBe(false);
  });

  it('no opina de una clave que todavía no sirve', () => {
    expect(claveFacil('12345')).toBe(false);
    expect(claveFacil('')).toBe(false);
  });
});
