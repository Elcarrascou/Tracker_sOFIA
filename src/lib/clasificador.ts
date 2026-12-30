import { leerFecha, type FechaLeida } from './fechas';
import { buscarFrase, mayusculaInicial, normalizar, palabras, raices, raiz, type Palabra } from './texto';
import type { Maestras } from './tipos';

/**
 * Entiende una tarea escrita a la rápida: a qué proyecto va, quién la ve,
 * para cuándo y con qué contraparte. Todo ocurre en el dispositivo, con las
 * palabras clave de los mantenedores y con lo que el equipo ya clasificó.
 */

export interface TareaConocida {
  titulo: string;
  proyecto_id: string | null;
}

export interface Lectura {
  titulo: string;
  detalle: string | null;
  proyecto: { id: string; motivo: string } | null;
  /** Otros proyectos posibles, del más al menos probable. */
  alternativas: string[];
  responsable_id: string | null;
  contraparte_id: string | null;
  prioridad_id: string | null;
  tipo_id: string | null;
  fecha: FechaLeida | null;
}

interface Clave {
  id: string;
  texto: string;
  frase: string[];
}

export interface Indice {
  clavesProyecto: Clave[];
  nombresProyecto: Map<string, string[]>;
  lideres: Map<string, string>;
  historial: Map<string, Map<string, number>>;
  personas: { id: string; formas: string[][] }[];
  contrapartes: (Clave & { esNombre: boolean })[];
  prioridades: Clave[];
  tipos: Clave[];
}

const VACIAS = new Set(
  (
    'a al ante con contra de del desde e el ella en entre es esa ese eso esta este esto favor ha hacer hasta hay la las le les lo los ' +
    'me mi muy no nos o para pero por porfa que se segun ser si sin sobre su sus tal te tema tener todo tu un una uno unos unas ver y ya'
  )
    .split(' ')
    .map(raiz),
);

/** Palabras que se repiten entre proyectos y por sí solas no dicen de cuál se trata. */
const GENERICAS = new Set(
  (
    'activacion activar ajuste app area avance boton cambio campana canal cliente contenido desarrollo despliegue equipo etapa existente ' +
    'fase flujo gestion implementacion implementar integracion integrar lanzamiento lanzar linea mejora migracion nueva nuevo ott pagina ' +
    'plan plataforma portal proceso producto programa proyecto prueba reunion revisar salida servicio sistema solicitud television tv web'
  )
    .split(' ')
    .map(raiz),
);

const PUNTOS_CLAVE = 10;
const PUNTOS_NOMBRE = 4;
const PUNTOS_GENERICA = 1;
const MINIMO = 3;
const VENTAJA = 1;
const LARGO_TITULO = 240;

function claves(lista: { id: string; palabras_clave: string[] }[]): Clave[] {
  return lista.flatMap((x) =>
    x.palabras_clave
      .map((texto) => ({ id: x.id, texto, frase: raices(texto) }))
      .filter((c) => c.frase.length > 0),
  );
}

function distintivas(nombre: string): string[] {
  return [...new Set(raices(nombre))].filter((r) => r.length > 1 && !VACIAS.has(r));
}

/** Palabras clave sugeridas al crear un proyecto: lo distintivo de su nombre. */
export function sugerirClaves(nombre: string): string[] {
  const compuesto = nombre.normalize('NFC');
  const vistas = new Set<string>();
  const salida: string[] = [];
  for (const p of palabras(normalizar(compuesto))) {
    if (p.raiz.length < 3 || VACIAS.has(p.raiz) || GENERICAS.has(p.raiz) || /^\d+$/.test(p.forma)) continue;
    if (vistas.has(p.raiz)) continue;
    vistas.add(p.raiz);
    salida.push(compuesto.slice(p.desde, p.hasta).toLowerCase());
  }
  return salida;
}

export function indexar(m: Maestras, tareas: Iterable<TareaConocida>): Indice {
  const proyectos = m.proyectos.filter((p) => p.activo);
  const vigentes = new Set(proyectos.map((p) => p.id));

  const historial = new Map<string, Map<string, number>>();
  for (const t of tareas) {
    if (!t.proyecto_id || !vigentes.has(t.proyecto_id)) continue;
    for (const r of distintivas(t.titulo)) {
      if (GENERICAS.has(r)) continue;
      let porProyecto = historial.get(r);
      if (!porProyecto) historial.set(r, (porProyecto = new Map()));
      porProyecto.set(t.proyecto_id, (porProyecto.get(t.proyecto_id) ?? 0) + 1);
    }
  }

  const contrapartes = m.contrapartes.filter((c) => c.activo);
  return {
    clavesProyecto: claves(proyectos),
    nombresProyecto: new Map(proyectos.map((p) => [p.id, distintivas(p.nombre)])),
    lideres: new Map(proyectos.flatMap((p) => (p.lider_id ? [[p.id, p.lider_id] as const] : []))),
    historial,
    personas: m.personas
      .filter((p) => p.activo)
      .map((p) => ({ id: p.id, formas: [p.nombre, ...p.apodos].map(raices).filter((f) => f.length > 0) })),
    contrapartes: [
      ...contrapartes.map((c) => ({ id: c.id, texto: c.nombre, frase: raices(c.nombre), esNombre: true })),
      ...claves(contrapartes).map((c) => ({ ...c, esNombre: false })),
    ].filter((c) => c.frase.length > 0),
    prioridades: claves(m.prioridades.filter((p) => p.activo && !p.es_inicial)),
    tipos: claves(m.tipos.filter((t) => t.activo && !t.es_inicial)),
  };
}

/* ---------- Proyecto ---------- */

function puntuarProyectos(lista: Palabra[], indice: Indice, autor: string | null) {
  const puntos = new Map<string, { total: number; motivo: string; mejor: number }>();
  const sumar = (id: string, n: number, motivo: string) => {
    const p = puntos.get(id) ?? { total: 0, motivo: '', mejor: 0 };
    p.total += n;
    if (n > p.mejor) {
      p.mejor = n;
      p.motivo = motivo;
    }
    puntos.set(id, p);
  };

  const cubiertas = new Map<string, Set<string>>();
  for (const c of indice.clavesProyecto) {
    if (buscarFrase(lista, c.frase) < 0) continue;
    // «hbo» dentro de «hbo max» no suma dos veces.
    const ya = cubiertas.get(c.id) ?? new Set<string>();
    const nuevas = c.frase.filter((r) => !ya.has(r));
    if (nuevas.length === 0) continue;
    sumar(c.id, (ya.size === 0 ? PUNTOS_CLAVE : 0) + (nuevas.length - 1) * 2, `por «${c.texto}»`);
    nuevas.forEach((r) => ya.add(r));
    cubiertas.set(c.id, ya);
  }

  const unicas = [...new Set(lista.map((p) => p.raiz))].filter((r) => !VACIAS.has(r));
  for (const r of unicas) {
    const forma = lista.find((p) => p.raiz === r)!.forma;
    const conNombre = [...indice.nombresProyecto].filter(([, nombre]) => nombre.includes(r)).map(([id]) => id);
    for (const id of conNombre) {
      if (cubiertas.get(id)?.has(r)) continue;
      const base = GENERICAS.has(r) ? PUNTOS_GENERICA : PUNTOS_NOMBRE;
      sumar(id, base / conNombre.length, `por «${forma}»`);
    }
    const vistas = indice.historial.get(r);
    if (vistas) {
      const total = [...vistas.values()].reduce((a, b) => a + b, 0);
      for (const [id, n] of vistas) {
        sumar(id, (n / total) * Math.min(n, 3), `se parece a otras tareas con «${forma}»`);
      }
    }
  }

  if (autor) {
    for (const [id, p] of puntos) {
      if (indice.lideres.get(id) === autor) p.total += 1;
    }
  }
  return [...puntos].map(([id, p]) => ({ id, ...p })).sort((a, b) => b.total - a.total);
}

/* ---------- Personas ---------- */

const NO_ES_RESPONSABLE = new Set(['con', 'de', 'del', 'a', 'al', 'para', 'por', 'y', 'e', 'o', 'segun', 'como']);

interface PersonaLeida {
  id: string;
  desde: number;
  hasta: number;
  mencion: boolean;
}

function leerPersona(texto: string, normal: string, lista: Palabra[], indice: Indice): PersonaLeida | null {
  for (const m of normal.matchAll(/(?<![\p{L}\p{N}.])@([\p{L}\p{N}]+)/gu)) {
    const r = raiz(m[1]!);
    const exacta = indice.personas.find((p) => p.formas.some((f) => f[0] === r));
    const parecidas = indice.personas.filter((p) => p.formas.some((f) => f[0]!.startsWith(m[1]!)));
    const elegida = exacta ?? (parecidas.length === 1 ? parecidas[0] : undefined);
    if (elegida) return { id: elegida.id, desde: m.index, hasta: m.index + m[0].length, mencion: true };
  }

  let primera: { id: string; i: number; largo: number } | null = null;
  for (const p of indice.personas) {
    for (const forma of p.formas) {
      for (let i = buscarFrase(lista, forma); i >= 0; i = buscarFrase(lista, forma, i + 1)) {
        const anterior = lista[i - 1];
        const pegada = anterior && /^\s+$/.test(texto.slice(anterior.hasta, lista[i]!.desde));
        if (pegada && NO_ES_RESPONSABLE.has(anterior.forma)) continue;
        if (!primera || i < primera.i || (i === primera.i && forma.length > primera.largo)) {
          primera = { id: p.id, i, largo: forma.length };
        }
        break;
      }
    }
  }
  if (!primera) return null;
  return {
    id: primera.id,
    desde: lista[primera.i]!.desde,
    hasta: lista[primera.i + primera.largo - 1]!.hasta,
    mencion: false,
  };
}

/* ---------- Contraparte, prioridad y tipo ---------- */

function leerContraparte(texto: string, lista: Palabra[], indice: Indice): string | null {
  const puntos = new Map<string, number>();
  for (const c of indice.contrapartes) {
    let mejor = 0;
    for (let i = buscarFrase(lista, c.frase); i >= 0; i = buscarFrase(lista, c.frase, i + 1)) {
      const p = lista[i]!;
      const trasCon = lista[i - 1]?.forma === 'con';
      // «TI» es un área; «ti» es una persona.
      const siglaCorta = c.frase.length === 1 && p.forma.length <= 2;
      const original = texto.slice(p.desde, p.hasta);
      if (siglaCorta && original !== original.toUpperCase() && !trasCon) continue;
      mejor = Math.max(mejor, (c.esNombre ? 3 : 2) + (trasCon ? 5 : 0) + (c.frase.length - 1) * 0.5);
    }
    if (mejor > 0) puntos.set(c.id, Math.max(mejor, puntos.get(c.id) ?? 0));
  }
  return [...puntos].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function primeraClave(lista: Palabra[], opciones: Clave[]): string | null {
  let elegida: { id: string; i: number } | null = null;
  for (const c of opciones) {
    const i = buscarFrase(lista, c.frase);
    if (i >= 0 && (!elegida || i < elegida.i)) elegida = { id: c.id, i };
  }
  return elegida?.id ?? null;
}

/* ---------- Título ---------- */

function limpiarTitulo(texto: string, persona: PersonaLeida | null, fecha: FechaLeida | null): string {
  const recortes: [number, number][] = [];

  // La fecha se quita solo si cierra la frase: ahí no aporta más que el dato ya leído.
  let fin = texto.length;
  const alCierre = (hasta: number) => /^[\s.,;:!)]*$/.test(texto.slice(hasta, fin));
  if (persona?.mencion) {
    recortes.push([persona.desde, persona.hasta]);
    if (alCierre(persona.hasta)) fin = persona.desde;
  }
  if (fecha && alCierre(fecha.hasta)) recortes.push([fecha.desde, fin]);

  // «Daniel, por favor, revisa…» queda como «Revisa…» con Daniel de responsable.
  if (persona && !persona.mencion && persona.desde === 0) {
    const llamado = /^\s*[,:]\s*(?:por\s+fa(?:vor)?\s*,?\s+|porfa\s*,?\s+)?/iu.exec(texto.slice(persona.hasta));
    if (llamado) recortes.push([0, persona.hasta + llamado[0].length]);
  }

  let salida = texto;
  for (const [a, b] of recortes.sort((x, y) => y[0] - x[0])) salida = `${salida.slice(0, a)} ${salida.slice(b)}`;
  salida = salida
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?)])/g, '$1')
    .replace(/^[\s,;:.]+|[\s,;:]+$/g, '');
  return mayusculaInicial(salida || texto.trim());
}

/* ---------- Lectura completa ---------- */

export interface Omitir {
  fecha?: boolean;
  persona?: boolean;
}

/**
 * Lee una línea. `omitir` sirve cuando la persona corrige lo leído: si dice que
 * «el viernes» no era una fecha, el título conserva esas palabras.
 */
export function entender(
  linea: string,
  indice: Indice,
  { autor, hoy, omitir = {} }: { autor: string | null; hoy: string; omitir?: Omitir },
): Lectura {
  const texto = linea.normalize('NFC').trim();
  const normal = normalizar(texto);
  const lista = palabras(normal);

  const persona = omitir.persona ? null : leerPersona(texto, normal, lista, indice);
  const fecha = omitir.fecha ? null : leerFecha(texto, hoy);

  const orden = puntuarProyectos(lista, indice, autor);
  const [primero, segundo] = orden;
  const seguro = primero && primero.total >= MINIMO && primero.total - (segundo?.total ?? 0) >= VENTAJA;

  let titulo = limpiarTitulo(texto, persona, fecha);
  let detalle: string | null = null;
  if (titulo.length > LARGO_TITULO) {
    detalle = texto;
    const corte = titulo.lastIndexOf(' ', LARGO_TITULO);
    titulo = `${titulo.slice(0, corte > LARGO_TITULO / 2 ? corte : LARGO_TITULO)}…`;
  }

  return {
    titulo,
    detalle,
    proyecto: seguro ? { id: primero.id, motivo: primero.motivo } : null,
    alternativas: orden
      .slice(seguro ? 1 : 0)
      .filter((p) => p.total >= 1)
      .slice(0, 3)
      .map((p) => p.id),
    responsable_id: persona?.id ?? null,
    contraparte_id: leerContraparte(texto, lista, indice),
    prioridad_id: primeraClave(lista, indice.prioridades),
    tipo_id: primeraClave(lista, indice.tipos),
    fecha,
  };
}
