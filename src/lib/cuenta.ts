import { CLAVE_MAXIMA, CLAVE_MINIMA, normalizarUsuario } from '../../supabase/functions/_shared/cuenta';

// Las mismas reglas que aplican las funciones Edge, para avisar antes de enviar.
export * from '../../supabase/functions/_shared/cuenta';

/** Propone el primer nombre como usuario; si ya está tomado, le suma el apellido o un número. */
export function sugerirUsuario(nombre: string, tomados: readonly string[] = []): string {
  const [primero, segundo] = normalizarUsuario(nombre)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (!primero) return '';
  const corto = (texto: string) => texto.slice(0, 27).replace(/\.$/, '');
  const base = corto(primero);
  const candidatos = segundo ? [base, corto(`${primero}.${segundo}`)] : [base];
  const libre = candidatos.find((c) => c.length >= 2 && !tomados.includes(c));
  if (libre) return libre;
  for (let n = 2; ; n++) if (!tomados.includes(`${base}${n}`)) return `${base}${n}`;
}

// Sin letras ni números que se confundan al dictarlos: i, l, o, 0, 1.
const LETRAS = 'abcdefghjkmnpqrstuvwxyz';
const NUMEROS = '23456789';

/** Una clave corta de dictar y difícil de adivinar, como "kmrt-wqzn-58". */
export function sugerirClave(): string {
  const azar = (tope: number) => {
    // Se descartan los valores que harían más probables algunas letras.
    const justo = 256 - (256 % tope);
    let n = 256;
    while (n >= justo) n = crypto.getRandomValues(new Uint8Array(1))[0] ?? 256;
    return n % tope;
  };
  const elegir = (de: string, cuantas: number) =>
    Array.from({ length: cuantas }, () => de.charAt(azar(de.length))).join('');
  return `${elegir(LETRAS, 4)}-${elegir(LETRAS, 4)}-${elegir(NUMEROS, 2)}`;
}

const COMUNES = /^(clave|claro|password|contrasena|qwerty|asdf|abc)/;

const esCorrida = (texto: string) => {
  const saltos = [...texto].slice(1).map((c, i) => c.charCodeAt(0) - texto.charCodeAt(i));
  return saltos.every((s) => s === saltos[0] && Math.abs(s) <= 1);
};

/** Las que se prueban primero al adivinar: solo números, corridas, palabras típicas o el propio nombre. */
export function claveFacil(clave: string, usuario = '', nombre = ''): boolean {
  if (clave.length < CLAVE_MINIMA || clave.length > CLAVE_MAXIMA) return false;
  const c = normalizarUsuario(clave);
  if (/^\d+$/.test(c) || esCorrida(c) || COMUNES.test(c)) return true;
  return [usuario, ...nombre.split(/\s+/)]
    .map(normalizarUsuario)
    .some((propia) => propia.length >= 3 && c.includes(propia));
}
