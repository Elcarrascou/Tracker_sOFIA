/**
 * Minúsculas y sin tildes, conservando el largo: cada posición del resultado
 * corresponde a la misma posición del texto original (que debe venir en NFC).
 */
export function normalizar(texto: string): string {
  let salida = '';
  for (let i = 0; i < texto.length; i++) {
    const base = texto.charAt(i).normalize('NFD').charAt(0).toLowerCase();
    salida += base.charAt(0) || ' ';
  }
  return salida;
}

export interface Palabra {
  /** Forma normalizada, tal como aparece. */
  forma: string;
  /** Forma recortada para comparar singular y plural. */
  raiz: string;
  desde: number;
  hasta: number;
}

/** Recorta plurales simples: landings/landing, clientes/cliente, legales/legal. */
export function raiz(forma: string): string {
  let r = forma;
  if (r.length > 3 && r.endsWith('s')) r = r.slice(0, -1);
  if (r.length > 4 && r.endsWith('e')) r = r.slice(0, -1);
  return r;
}

export function palabras(normalizado: string): Palabra[] {
  const lista: Palabra[] = [];
  for (const m of normalizado.matchAll(/[\p{L}\p{N}]+/gu)) {
    lista.push({ forma: m[0], raiz: raiz(m[0]), desde: m.index, hasta: m.index + m[0].length });
  }
  return lista;
}

export function raices(texto: string): string[] {
  return palabras(normalizar(texto.normalize('NFC'))).map((p) => p.raiz);
}

/** Posición de una frase (como raíces) dentro de una lista de palabras, o -1. */
export function buscarFrase(lista: Palabra[], frase: string[], desde = 0): number {
  if (frase.length === 0) return -1;
  for (let i = desde; i + frase.length <= lista.length; i++) {
    if (frase.every((r, j) => lista[i + j]!.raiz === r)) return i;
  }
  return -1;
}

export function mayusculaInicial(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Separa un texto pegado en líneas de tarea, sin viñetas, numeración ni casillas. */
export function separarLineas(texto: string): string[] {
  return texto
    .normalize('NFC')
    .split(/\r?\n/)
    .map((linea) =>
      linea
        .replace(/^\s*(?:[-*•·–—▪◦]\s+|\d{1,2}[.)]\s+)?(?:\[[ xX]?\]\s*)?/u, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}
