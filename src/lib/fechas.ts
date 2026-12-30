import { normalizar } from './texto';

const DIA_MS = 86_400_000;
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const NUMEROS: Record<string, number> = {
  un: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  diez: 10,
  quince: 15,
};

/* ---------- Fechas como texto AAAA-MM-DD (sin horas ni zonas) ---------- */

function aMs(iso: string): number {
  return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
}

function aIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function armar(anio: number, mes: number, dia: number): string | null {
  const ms = Date.UTC(anio, mes - 1, dia);
  const d = new Date(ms);
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? aIso(ms) : null;
}

/** Fecha de hoy según el reloj del dispositivo. */
export function hoyIso(ahora = new Date()): string {
  return aIso(Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()));
}

/** Día local en que ocurrió un instante guardado en la base. */
export function diaLocal(instante: string): string {
  return hoyIso(new Date(instante));
}

export function sumarDias(iso: string, dias: number): string {
  return aIso(aMs(iso) + dias * DIA_MS);
}

export function diferenciaDias(desde: string, hasta: string): number {
  return Math.round((aMs(hasta) - aMs(desde)) / DIA_MS);
}

/** 0 = domingo … 6 = sábado. */
export function diaSemana(iso: string): number {
  return new Date(aMs(iso)).getUTCDay();
}

export function lunesDe(iso: string): string {
  return sumarDias(iso, -((diaSemana(iso) + 6) % 7));
}

export function primeroDelMes(iso: string, meses = 0): string {
  return aIso(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + meses, 1));
}

function finDeMes(iso: string): string {
  return sumarDias(primeroDelMes(iso, 1), -1);
}

/* ---------- Mostrar ---------- */

/** «vie 15 ene», con año solo si no es el actual. */
export function fechaCorta(iso: string, hoy = hoyIso()): string {
  const mes = MESES[+iso.slice(5, 7) - 1]!.slice(0, 3);
  const anio = iso.slice(0, 4) === hoy.slice(0, 4) ? '' : ` ${iso.slice(0, 4)}`;
  return `${DIAS_CORTOS[diaSemana(iso)]} ${+iso.slice(8, 10)} ${mes}${anio}`;
}

export function fechaLarga(iso: string): string {
  return `${DIAS_LARGOS[diaSemana(iso)]} ${+iso.slice(8, 10)} de ${MESES[+iso.slice(5, 7) - 1]}`;
}

export function fechaRelativa(iso: string, hoy = hoyIso()): string {
  const dias = diferenciaDias(hoy, iso);
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  if (dias === -1) return 'Ayer';
  return fechaCorta(iso, hoy);
}

/** «hace 5 min», «ayer», «12 ene». */
export function haceCuanto(instante: string, ahora = Date.now()): string {
  const min = Math.floor((ahora - Date.parse(instante)) / 60_000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  const hoy = hoyIso(new Date(ahora));
  const dia = diaLocal(instante);
  if (dia === hoy) return `hace ${horas} h`;
  if (dia === sumarDias(hoy, -1)) return 'ayer';
  return fechaCorta(dia, hoy);
}

/* ---------- Leer fechas escritas ---------- */

export interface FechaLeida {
  iso: string;
  /** Tramo del texto que habla de la fecha, con sus preposiciones. */
  desde: number;
  hasta: number;
}

const ANTES = String.raw`(?<![\p{L}\p{N}/.,-])`;
const DESPUES = String.raw`(?![\p{L}\p{N}/])`;
const DIA_RE = DIAS.join('|');
const MES_RE = [...MESES, 'setiembre'].join('|');
const NUM_RE = `\\d{1,3}|${Object.keys(NUMEROS).join('|')}`;

function numeroDeMes(nombre: string): number {
  return nombre === 'setiembre' ? 9 : MESES.indexOf(nombre) + 1;
}

function proximoDiaDelMes(hoy: string, dia: number): string | null {
  for (let i = 0; i < 12; i++) {
    const base = primeroDelMes(hoy, i);
    const iso = armar(+base.slice(0, 4), +base.slice(5, 7), dia);
    if (iso && iso >= hoy) return iso;
  }
  return null;
}

/** Sin año: si ya pasó hace poco habla del pasado; si pasó hace mucho, es el próximo año. */
function conAnio(hoy: string, mes: number, dia: number, anio?: string): string | null {
  if (anio) {
    const iso = armar(anio.length === 2 ? 2000 + +anio : +anio, mes, dia);
    return iso && iso >= hoy ? iso : null;
  }
  const actual = armar(+hoy.slice(0, 4), mes, dia);
  if (actual && actual >= hoy) return actual;
  if (actual && diferenciaDias(actual, hoy) <= 90) return null;
  return armar(+hoy.slice(0, 4) + 1, mes, dia);
}

type Lector = (m: RegExpMatchArray, hoy: string) => string | null;

function patron(fuente: string): RegExp {
  return new RegExp(`${ANTES}(?:${fuente})${DESPUES}`, 'gu');
}

// En orden: los más específicos primero, para que «lunes 15 de enero» no se lea como «lunes».
const LECTORES: [RegExp, Lector][] = [
  [
    patron(`(?:(?:${DIA_RE})\\s+)?(\\d{1,2})\\s+(?:de\\s+)?(${MES_RE})(?:\\s+(?:de\\s+|del\\s+)?(\\d{4}))?`),
    (m, hoy) => conAnio(hoy, numeroDeMes(m[2]!), +m[1]!, m[3]),
  ],
  [
    patron(`(?:(?:${DIA_RE})\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`),
    (m, hoy) => (m[0] === '24/7' ? null : conAnio(hoy, +m[2]!, +m[1]!, m[3])),
  ],
  [patron(`(\\d{1,2})-(\\d{1,2})-(\\d{4})`), (m, hoy) => conAnio(hoy, +m[2]!, +m[1]!, m[3])],
  [patron(`(?:${DIA_RE})\\s+(\\d{1,2})`), (m, hoy) => (+m[1]! <= 31 ? proximoDiaDelMes(hoy, +m[1]!) : null)],
  [patron('pasado\\s+manana'), (_, hoy) => sumarDias(hoy, 2)],
  [patron('manana'), (_, hoy) => sumarDias(hoy, 1)],
  [patron('hoy(?:\\s+dia)?'), (_, hoy) => hoy],
  [
    patron('(?:proxima\\s+semana|semana\\s+que\\s+viene|semana\\s+siguiente)'),
    (_, hoy) => sumarDias(lunesDe(hoy), 11),
  ],
  [
    patron('esta\\s+semana'),
    (_, hoy) => {
      const viernes = sumarDias(lunesDe(hoy), 4);
      return viernes >= hoy ? viernes : sumarDias(lunesDe(hoy), 6);
    },
  ],
  [patron('fin(?:es)?\\s+de(?:\\s+este)?\\s+mes'), (_, hoy) => finDeMes(hoy)],
  [
    patron(`fin(?:es)?\\s+de\\s+(${MES_RE})`),
    (m, hoy) => {
      const mes = numeroDeMes(m[1]!);
      const anio = +hoy.slice(0, 4) + (mes < +hoy.slice(5, 7) ? 1 : 0);
      return finDeMes(armar(anio, mes, 1)!);
    },
  ],
  [
    patron(`(?:en|dentro\\s+de)\\s+(${NUM_RE})\\s+(dias?|semanas?|mes(?:es)?)`),
    (m, hoy) => {
      const n = NUMEROS[m[1]!] ?? +m[1]!;
      if (m[2]!.startsWith('dia')) return sumarDias(hoy, n);
      if (m[2]!.startsWith('semana')) return sumarDias(hoy, n * 7);
      const destino = primeroDelMes(hoy, n);
      return (
        armar(+destino.slice(0, 4), +destino.slice(5, 7), +hoy.slice(8, 10)) ?? finDeMes(destino)
      );
    },
  ],
  [
    patron(`(?:proximo\\s+)?(${DIA_RE})(?:\\s+(?:proximo|que\\s+viene))?`),
    (m, hoy) => sumarDias(hoy, (DIAS.indexOf(m[1]!) - diaSemana(hoy) + 7) % 7 || 7),
  ],
  [
    patron('(?<=(?:para|hasta|tardar|antes\\s+de|entrega)\\s*(?:el|l)\\s+(?:dia\\s+)?)(\\d{1,2})(?=\\s*(?:$|[.,;:!?)]))'),
    (m, hoy) => (+m[1]! >= 1 && +m[1]! <= 31 ? proximoDiaDelMes(hoy, +m[1]!) : null),
  ],
];

// Palabras que acompañan a la fecha y se van con ella: «a más tardar el viernes».
const PREFIJO =
  /(?<![\p{L}\p{N}])(?:(?:para|hasta|antes\s+del?|a\s+mas\s+tardar|de\s+aqui\s+al?|desde|a|al|el|la|este|proximo|dia|durante|,)\s+)+$/u;
const PLAZO = /\b(?:para|hasta|antes|tardar|aqui)\b/u;
// Lo que viene antes y cambia el sentido: «la reunión del lunes», «todos los lunes», «por la mañana».
const NO_ES_PLAZO = /(?:^|\s)(?:del|los|cada|ayer|desde\s+el|a\s+partir\s+del?)\s+$/u;
const MANANA_DEL_DIA = /(?:^|\s)(?:la|una|toda|cada|de|media)\s+$/u;

/**
 * Busca un plazo escrito en español dentro de una tarea.
 * Prefiere el que viene con «para», «antes de» o «hasta»; si no, el último mencionado.
 */
export function leerFecha(texto: string, hoy: string): FechaLeida | null {
  const t = normalizar(texto);
  const ocupado: [number, number][] = [];
  const hallazgos: (FechaLeida & { plazo: boolean })[] = [];

  for (const [re, leer] of LECTORES) {
    for (const m of t.matchAll(re)) {
      const inicio = m.index;
      const fin = inicio + m[0].length;
      if (ocupado.some(([a, b]) => inicio < b && fin > a)) continue;
      ocupado.push([inicio, fin]);

      const previo = t.slice(0, inicio);
      if (NO_ES_PLAZO.test(previo) && !/antes\s+del\s+$/u.test(previo)) continue;
      if (m[0] === 'manana' && MANANA_DEL_DIA.test(previo)) continue;
      if (/^\s+pasad[oa]\b/u.test(t.slice(fin))) continue;

      const iso = leer(m, hoy);
      if (!iso) continue;
      const prefijo = PREFIJO.exec(previo)?.[0] ?? '';
      hallazgos.push({ iso, desde: inicio - prefijo.length, hasta: fin, plazo: PLAZO.test(prefijo) });
    }
  }

  if (hallazgos.length === 0) return null;
  hallazgos.sort((a, b) => a.desde - b.desde);
  const elegido = hallazgos.findLast((h) => h.plazo) ?? hallazgos.at(-1)!;
  return { iso: elegido.iso, desde: elegido.desde, hasta: elegido.hasta };
}
