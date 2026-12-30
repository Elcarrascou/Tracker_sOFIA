'use client';

import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { hoyIso } from './fechas';
import { entrarCon } from './acceso';
import { llamarUsuarios, sb } from './supabase';
import type { Comentario, Maestras, NombreMaestra, Persona, Tarea } from './tipos';

export type Fase = 'cargando' | 'listo' | 'sin_sesion' | 'sin_acceso' | 'error';

/** Tarea tal como se inserta. El id nace en el navegador: reintentar un envío nunca duplica. */
export interface FilaNueva {
  id: string;
  titulo: string;
  detalle: string;
  proyecto_id: string | null;
  padre_id: string | null;
  responsable_id: string | null;
  contraparte_id: string | null;
  estado_id: string | null;
  prioridad_id: string | null;
  tipo_id: string | null;
  fecha_inicio: string | null;
  fecha_limite: string | null;
  clasificacion_auto: boolean;
}

export type CambioTarea = Partial<Omit<FilaNueva, 'id'>>;

interface FilaTarea extends Omit<Tarea, 'tiene_detalle' | 'comentarios'> {
  detalle?: string | null;
  eliminada_en: string | null;
}

export interface Aviso {
  id: number;
  texto: string;
  tono: 'normal' | 'error';
  accion?: { texto: string; hacer: () => void };
}

export interface Estado extends Maestras {
  fase: Fase;
  yo: Persona | null;
  hoy: string;
  tareas: ReadonlyMap<string, Tarea>;
  /** Terminadas hace más de 90 días, contadas por proyecto. */
  antiguas: ReadonlyMap<string, number>;
  /** Anotadas en este equipo que todavía no llegan a la base. */
  cola: readonly FilaNueva[];
  enLinea: boolean;
  avisos: readonly Aviso[];
  /** Texto que la base rechazó: vuelve al campo de captura. */
  devuelto: string;
  /** Cambia cada vez que se mueve un comentario; el detalle abierto lo usa para refrescarse. */
  pulso: { tarea: string | null; n: number };
}

const INICIAL: Estado = {
  fase: 'cargando',
  yo: null,
  hoy: '1970-01-01',
  tareas: new Map(),
  antiguas: new Map(),
  cola: [],
  enLinea: true,
  avisos: [],
  devuelto: '',
  pulso: { tarea: null, n: 0 },
  personas: [],
  estados: [],
  prioridades: [],
  tipos: [],
  categorias: [],
  contrapartes: [],
  proyectos: [],
};

const TABLAS: NombreMaestra[] = ['personas', 'estados', 'prioridades', 'tipos', 'categorias', 'contrapartes', 'proyectos'];
const PAGINA = 1000;

let estado: Estado = INICIAL;
const oyentes = new Set<() => void>();

function poner(cambio: Partial<Estado>) {
  estado = { ...estado, ...cambio };
  for (const avisar of oyentes) avisar();
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => void oyentes.delete(oyente);
}

export const leerEstado = () => estado;

export function useAlmacen(): Estado {
  return useSyncExternalStore(suscribir, leerEstado, () => INICIAL);
}

const indices = new WeakMap<object, Map<string, unknown>>();

/** Busca en una lista maestra sin recorrerla cada vez. */
export function porId<T extends { id: string }>(lista: readonly T[], id: string | null | undefined): T | undefined {
  if (!id) return undefined;
  let indice = indices.get(lista) as Map<string, T> | undefined;
  if (!indice) indices.set(lista, (indice = new Map(lista.map((x) => [x.id, x]))));
  return indice.get(id);
}

// ------------------------------------------------------------------ avisos y errores

let numeroAviso = 0;

export function avisar(texto: string, opciones: { tono?: Aviso['tono']; accion?: Aviso['accion'] } = {}) {
  const aviso: Aviso = { id: ++numeroAviso, texto, tono: opciones.tono ?? 'normal', accion: opciones.accion };
  poner({ avisos: [...estado.avisos.filter((a) => a.texto !== texto), aviso].slice(-3) });
}

export function cerrarAviso(id: number) {
  poner({ avisos: estado.avisos.filter((a) => a.id !== id) });
}

interface ErrorBase {
  code?: string;
  message?: string;
}

const esTemporal = (status: number) => status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;

export function explicar(error: ErrorBase | null, status = 0): string {
  const codigo = error?.code ?? '';
  if (codigo === 'P0001') return error?.message ?? '';
  if (codigo === '23505') return 'Ya existe uno con ese nombre.';
  if (codigo === '23503') return 'Está en uso. Puedes archivarlo para que deje de aparecer.';
  if (codigo === '23514' || codigo === '22001') return 'Hay un dato que no es válido. Revísalo e inténtalo de nuevo.';
  if (codigo === '42501') return 'No tienes permiso para hacer ese cambio.';
  if (status === 0) return 'Sin conexión: el cambio no se guardó.';
  return 'No se pudo guardar. Inténtalo de nuevo.';
}

// ------------------------------------------------------------------ carga

/** Reloj lógico: lo que cambió después de pedir una carga gana sobre lo que esa carga traiga. */
let reloj = 0;
const toques = new Map<string, number>();
const tocar = (id: string) => toques.set(id, ++reloj);
const escrituras = new Map<string, number>();
const enCola = (id: string) => estado.cola.some((f) => f.id === id);

let numeroCarga = 0;
let ultimaCarga = 0;

async function leerMaestra(tabla: NombreMaestra) {
  const { data, error } = await sb().from(tabla).select('*').order('orden').order('nombre');
  if (error) throw error;
  return data;
}

async function leerTareas(): Promise<Tarea[]> {
  const todas: Tarea[] = [];
  let ultimo: string | null = null;
  for (;;) {
    let consulta = sb().from('tareas_vigentes').select('*').order('id').limit(PAGINA);
    if (ultimo) consulta = consulta.gt('id', ultimo);
    const { data, error } = await consulta;
    if (error) throw error;
    const pagina = (data ?? []) as Tarea[];
    todas.push(...pagina);
    if (pagina.length < PAGINA) return todas;
    ultimo = pagina[pagina.length - 1]!.id;
  }
}

async function leerAntiguas(): Promise<Map<string, number>> {
  const { data, error } = await sb().from('terminadas_antiguas').select('proyecto_id,total');
  if (error) throw error;
  return new Map((data ?? []).filter((f) => f.proyecto_id).map((f) => [f.proyecto_id as string, f.total as number]));
}

export async function cargar(): Promise<void> {
  const esta = ++numeroCarga;
  const desde = reloj;
  const {
    data: { session },
  } = await sb().auth.getSession();
  if (esta !== numeroCarga) return;
  if (!session) {
    olvidar('sin_sesion');
    return;
  }
  if (estado.fase !== 'listo') poner({ fase: 'cargando', hoy: hoyIso() });

  try {
    const [listas, filas, antiguas] = await Promise.all([Promise.all(TABLAS.map(leerMaestra)), leerTareas(), leerAntiguas()]);
    if (esta !== numeroCarga) return;
    const maestras = Object.fromEntries(TABLAS.map((t, i) => [t, listas[i]])) as unknown as Maestras;
    const yo = maestras.personas.find((p) => p.user_id === session.user.id) ?? null;
    if (!yo) {
      olvidar('sin_acceso');
      return;
    }

    const reciente = (id: string) => (toques.get(id) ?? 0) > desde || escrituras.has(id) || enCola(id);
    const tareas = new Map<string, Tarea>();
    for (const f of filas) if (!reciente(f.id)) tareas.set(f.id, f);
    for (const [id, t] of estado.tareas) if (reciente(id)) tareas.set(id, t);

    const primera = estado.yo?.id !== yo.id;
    const cola = primera ? recuperarCola(yo.id).filter((f) => !tareas.has(f.id)) : estado.cola;
    estado = { ...estado, ...maestras, yo };
    if (primera) for (const f of cola) tareas.set(f.id, provisoria(f));

    ultimaCarga = Date.now();
    poner({ fase: 'listo', hoy: hoyIso(), tareas, antiguas, cola });
    void vaciarCola();
  } catch {
    if (esta === numeroCarga && estado.fase !== 'listo') poner({ fase: 'error' });
  }
}

function olvidar(fase: Fase) {
  numeroCarga++;
  toques.clear();
  escrituras.clear();
  poner({ ...INICIAL, fase, hoy: hoyIso(), enLinea: estado.enLinea });
}

async function releer(ids: string[]) {
  const desde = reloj;
  const { data, error } = await sb().from('tareas_vigentes').select('*').in('id', ids);
  if (error) return false;
  const tareas = new Map(estado.tareas);
  const halladas = new Map((data as Tarea[]).map((t) => [t.id, t]));
  for (const id of ids) {
    if (escrituras.has(id) || enCola(id) || (toques.get(id) ?? 0) > desde) continue;
    const t = halladas.get(id);
    if (t) tareas.set(id, t);
    else tareas.delete(id);
  }
  poner({ tareas });
  return true;
}

const esperas = new Map<string, ReturnType<typeof setTimeout>>();

/** Varios cambios seguidos en una misma tabla se piden una sola vez. */
function pronto(clave: string, hacer: () => void, ms = 250) {
  clearTimeout(esperas.get(clave));
  esperas.set(clave, setTimeout(hacer, ms));
}

const versiones = new Map<NombreMaestra, number>();

async function releerMaestra(tabla: NombreMaestra) {
  const version = (versiones.get(tabla) ?? 0) + 1;
  versiones.set(tabla, version);
  try {
    const lista = await leerMaestra(tabla);
    if (versiones.get(tabla) !== version || estado.fase !== 'listo') return;
    const cambio = { [tabla]: lista } as Partial<Estado>;
    if (tabla === 'personas') {
      const yo = (lista as Persona[]).find((p) => p.id === estado.yo?.id);
      if (!yo) return olvidar('sin_acceso');
      cambio.yo = yo;
    }
    poner(cambio);
  } catch {
    // La próxima carga completa lo recupera.
  }
}

// ------------------------------------------------------------------ tiempo real

function aTarea(fila: FilaTarea, previa: Tarea | undefined): Tarea {
  const { detalle, eliminada_en: _, ...resto } = fila;
  return {
    ...resto,
    // Postgres omite en el aviso los textos largos que no cambiaron.
    tiene_detalle: detalle == null ? (previa?.tiene_detalle ?? false) : detalle !== '',
    comentarios: previa?.comentarios ?? 0,
  };
}

function aplicar(fila: FilaTarea) {
  const previa = estado.tareas.get(fila.id);
  if (escrituras.has(fila.id)) return;
  if (previa && Date.parse(previa.actualizado_en) > Date.parse(fila.actualizado_en)) return;
  tocar(fila.id);
  const tareas = new Map(estado.tareas);
  if (fila.eliminada_en) tareas.delete(fila.id);
  else tareas.set(fila.id, aTarea(fila, previa));
  poner({ tareas });
}

function alCambiar(evento: RealtimePostgresChangesPayload<Record<string, unknown>>) {
  if (estado.fase !== 'listo') return;
  if (evento.table === 'tareas') {
    if (evento.eventType === 'DELETE') return void pronto('todo', () => void cargar());
    const fila = evento.new as unknown as FilaTarea;
    // Una tarea que vuelve de la papelera trae comentarios que este aviso no cuenta.
    if (evento.eventType === 'UPDATE' && !estado.tareas.has(fila.id) && !fila.eliminada_en) return void releer([fila.id]);
    return aplicar(fila);
  }
  if (evento.table === 'comentarios') {
    const tarea = (evento.new as Partial<Comentario>).tarea_id ?? null;
    poner({ pulso: { tarea, n: estado.pulso.n + 1 } });
    if (evento.eventType === 'INSERT' && tarea) pronto(`comentarios:${tarea}`, () => void releer([tarea]));
    if (evento.eventType === 'DELETE') pronto('todo', () => void cargar(), 600);
    return;
  }
  const tabla = evento.table as NombreMaestra;
  if (TABLAS.includes(tabla)) pronto(tabla, () => void releerMaestra(tabla));
}

let canal: RealtimeChannel | null = null;

function escuchar() {
  if (canal) return;
  let conexiones = 0;
  canal = sb()
    .channel('portal')
    .on('postgres_changes', { event: '*', schema: 'public' }, alCambiar)
    .subscribe((situacion) => {
      // Al volver de un corte puede faltar algo de lo que pasó entremedio.
      if (situacion === 'SUBSCRIBED' && ++conexiones > 1) pronto('todo', () => void cargar());
    });
}

function dejarDeEscuchar() {
  if (canal) void sb().removeChannel(canal);
  canal = null;
}

let iniciado = false;

/** Enciende el almacén. Se puede llamar las veces que sea: solo la primera engancha los avisos del navegador. */
export function iniciar() {
  if (!iniciado) {
    iniciado = true;
    sb().auth.onAuthStateChange((evento) => {
      if (evento !== 'SIGNED_OUT') return;
      dejarDeEscuchar();
      olvidar('sin_sesion');
    });
    const revisarDia = () => {
      if (estado.fase === 'listo' && estado.hoy !== hoyIso()) poner({ hoy: hoyIso() });
    };
    setInterval(revisarDia, 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || estado.fase !== 'listo') return;
      revisarDia();
      if (Date.now() - ultimaCarga > 60_000) void cargar();
    });
    window.addEventListener('online', () => {
      poner({ enLinea: true });
      if (estado.fase === 'listo' || estado.fase === 'error') void cargar();
    });
    window.addEventListener('offline', () => poner({ enLinea: false }));
    poner({ enLinea: navigator.onLine });
  }
  if (estado.fase !== 'listo') void cargar().then(() => estado.fase === 'listo' && escuchar());
  else escuchar();
}

export async function salir() {
  await sb().auth.signOut({ scope: 'local' });
}

// ------------------------------------------------------------------ anotar

const claveCola = (persona: string, id = '') => `al-dia:cola:${persona}:${id}`;

function recuperarCola(persona: string): FilaNueva[] {
  const cola: FilaNueva[] = [];
  try {
    for (const clave of Object.keys(localStorage)) {
      if (!clave.startsWith(claveCola(persona))) continue;
      cola.push(JSON.parse(localStorage.getItem(clave) ?? '') as FilaNueva);
    }
  } catch {
    // Almacenamiento bloqueado o dañado: se sigue sin cola guardada.
  }
  return cola;
}

function guardarEnCola(fila: FilaNueva) {
  try {
    localStorage.setItem(claveCola(estado.yo!.id, fila.id), JSON.stringify(fila));
  } catch {
    // Sin almacenamiento local la tarea igual se envía; solo no sobrevive a cerrar la página.
  }
}

function sacarDeCola(ids: string[]) {
  for (const id of ids) {
    try {
      localStorage.removeItem(claveCola(estado.yo!.id, id));
    } catch {
      // Ver guardarEnCola.
    }
  }
  poner({ cola: estado.cola.filter((f) => !ids.includes(f.id)) });
}

const inicial = (lista: { id: string; es_inicial: boolean }[]) => lista.find((x) => x.es_inicial)?.id ?? lista[0]?.id ?? '';

/** Lo que se muestra mientras la base confirma. */
function provisoria(f: FilaNueva): Tarea {
  const ahora = new Date().toISOString();
  const { detalle, ...resto } = f;
  return {
    ...resto,
    estado_id: f.estado_id ?? inicial(estado.estados),
    prioridad_id: f.prioridad_id ?? inicial(estado.prioridades),
    tipo_id: f.tipo_id ?? inicial(estado.tipos),
    creada_por: estado.yo?.id ?? null,
    completada_en: null,
    creado_en: ahora,
    // Antigua a propósito: cualquier versión que llegue de la base la reemplaza.
    actualizado_en: '1970-01-01T00:00:00Z',
    tiene_detalle: detalle !== '',
    comentarios: 0,
  };
}

export const VACIA: Omit<FilaNueva, 'id' | 'titulo'> = {
  detalle: '',
  proyecto_id: null,
  padre_id: null,
  responsable_id: null,
  contraparte_id: null,
  estado_id: null,
  prioridad_id: null,
  tipo_id: null,
  fecha_inicio: null,
  fecha_limite: null,
  clasificacion_auto: false,
};

/** Anota al instante y envía por detrás. Devuelve los ids, por si hay que deshacer. */
export function anotar(nuevas: (Partial<FilaNueva> & { titulo: string })[]): string[] {
  const filas = nuevas.map((n) => ({ ...VACIA, ...n, id: crypto.randomUUID() }) satisfies FilaNueva);
  const tareas = new Map(estado.tareas);
  for (const f of filas) {
    guardarEnCola(f);
    tocar(f.id);
    tareas.set(f.id, provisoria(f));
  }
  poner({ tareas, cola: [...estado.cola, ...filas] });
  void vaciarCola();
  return filas.map((f) => f.id);
}

let envio: Promise<void> | null = null;

export function vaciarCola(): Promise<void> {
  return (envio ??= enviar().finally(() => {
    envio = null;
  }));
}

async function enviar() {
  let tamano = 50;
  while (estado.cola.length && estado.yo) {
    const lote = estado.cola.slice(0, tamano);
    const { data, error, status } = await sb()
      .from('tareas')
      .upsert(lote, { onConflict: 'id', ignoreDuplicates: true })
      .select();

    if (!error) {
      const ids = lote.map((f) => f.id);
      sacarDeCola(ids);
      const filas = data as FilaTarea[];
      for (const fila of filas) aplicar(fila);
      const faltan = ids.filter((id) => !filas.some((f) => f.id === id));
      if (faltan.length) await releer(faltan);
      continue;
    }
    if (esTemporal(status)) {
      pronto('cola', () => void vaciarCola(), 15_000);
      return;
    }
    // Una fila mala no puede frenar a las demás: se reintentan de a una.
    if (lote.length > 1) {
      tamano = 1;
      continue;
    }
    const [mala] = lote;
    sacarDeCola([mala!.id]);
    const tareas = new Map(estado.tareas);
    tareas.delete(mala!.id);
    poner({ tareas, devuelto: mala!.padre_id ? estado.devuelto : [estado.devuelto, mala!.titulo].filter(Boolean).join('\n') });
    avisar(`No se pudo anotar «${mala!.titulo}». ${explicar(error, status)}`, { tono: 'error' });
  }
}

export function recogerDevuelto(): string {
  const texto = estado.devuelto;
  if (texto) poner({ devuelto: '' });
  return texto;
}

// ------------------------------------------------------------------ cambiar tareas

function pintar(id: string, cambio: CambioTarea) {
  const t = estado.tareas.get(id);
  if (!t) return;
  const { detalle, ...resto } = cambio;
  const nueva = { ...t, ...resto } as Tarea;
  if (detalle !== undefined) nueva.tiene_detalle = detalle !== '';
  if (cambio.estado_id) {
    const terminada = porId(estado.estados, cambio.estado_id)?.tipo === 'terminada';
    nueva.completada_en = terminada ? (t.completada_en ?? new Date().toISOString()) : null;
  }
  const tareas = new Map(estado.tareas);
  tareas.set(id, nueva);
  if ('proyecto_id' in cambio) {
    for (const h of tareas.values()) if (h.padre_id === id) tareas.set(h.id, { ...h, proyecto_id: nueva.proyecto_id });
  }
  tocar(id);
  poner({ tareas });
}

export async function cambiarTarea(id: string, cambio: CambioTarea): Promise<boolean> {
  if (enCola(id)) {
    pintar(id, cambio);
    if (envio) await envio;
    if (enCola(id)) {
      const cola = estado.cola.map((f) => (f.id === id ? { ...f, ...cambio } : f));
      guardarEnCola(cola.find((f) => f.id === id)!);
      poner({ cola });
      return true;
    }
  }

  const antes = estado.tareas.get(id);
  if (!antes) return false;
  pintar(id, cambio);
  escrituras.set(id, (escrituras.get(id) ?? 0) + 1);
  const { data, error, status } = await sb().from('tareas').update(cambio).eq('id', id).select().maybeSingle();
  const quedan = (escrituras.get(id) ?? 1) - 1;
  if (quedan > 0) escrituras.set(id, quedan);
  else escrituras.delete(id);

  if (error || !data) {
    if (quedan === 0 && !(await releer([id]))) {
      const previo = Object.fromEntries(Object.keys(cambio).map((k) => [k, antes[k as keyof Tarea]]));
      delete previo.detalle;
      pintar(id, previo as CambioTarea);
    }
    avisar(explicar(error, status), { tono: 'error' });
    return false;
  }
  if (quedan === 0) aplicar(data as FilaTarea);
  return true;
}

/** Marca una tarea como lista o la vuelve a abrir. */
export function marcar(tarea: Tarea, lista: boolean) {
  const destino = lista
    ? (estado.estados.find((e) => e.tipo === 'terminada' && e.activo) ?? estado.estados.find((e) => e.tipo === 'terminada'))
    : estado.estados.find((e) => e.es_inicial);
  if (!destino) return;
  const anterior = tarea.estado_id;
  void cambiarTarea(tarea.id, { estado_id: destino.id });
  if (!lista) return;
  let abiertas = 0;
  for (const h of estado.tareas.values()) if (h.padre_id === tarea.id && !h.completada_en) abiertas++;
  const resto = abiertas === 0 ? '' : abiertas === 1 ? ' Queda una subtarea abierta.' : ` Quedan ${abiertas} subtareas abiertas.`;
  avisar(`Lista: ${recortar(tarea.titulo)}.${resto}`, {
    accion: { texto: 'Deshacer', hacer: () => void cambiarTarea(tarea.id, { estado_id: anterior }) },
  });
}

export const recortar = (texto: string, largo = 48) => (texto.length > largo ? `${texto.slice(0, largo).trimEnd()}…` : texto);

export async function eliminarTareas(ids: string[], mensaje?: string) {
  if (envio) await envio;
  const locales = ids.filter(enCola);
  const enBase = ids.filter((id) => !locales.includes(id));
  const guardadas = [...estado.tareas.values()].filter((t) => ids.includes(t.id) || (t.padre_id && ids.includes(t.padre_id)));
  const tareas = new Map(estado.tareas);
  for (const t of guardadas) {
    tocar(t.id);
    tareas.delete(t.id);
  }
  if (locales.length) sacarDeCola(locales);
  poner({ tareas });
  if (enBase.length) {
    const { error, status } = await sb().from('tareas').update({ eliminada_en: new Date().toISOString() }).in('id', enBase);
    if (error) {
      const vuelta = new Map(estado.tareas);
      for (const t of guardadas) vuelta.set(t.id, t);
      poner({ tareas: vuelta });
      avisar(explicar(error, status), { tono: 'error' });
      return;
    }
  }
  if (mensaje) {
    avisar(mensaje, enBase.length ? { accion: { texto: 'Deshacer', hacer: () => void restaurarTareas(enBase, guardadas) } } : {});
  }
}

async function restaurarTareas(ids: string[], guardadas: Tarea[]) {
  const { error, status } = await sb().from('tareas').update({ eliminada_en: null }).in('id', ids);
  if (error) return avisar(explicar(error, status), { tono: 'error' });
  await releer(guardadas.map((t) => t.id));
}

// ------------------------------------------------------------------ maestras

export type Resultado = { ok: true; id: string } | { ok: false; error: string };

const CON_INICIAL: NombreMaestra[] = ['estados', 'prioridades', 'tipos'];

/** Crea la cuenta de una persona, o le cambia el usuario o la clave. */
export async function guardarCuenta(personaId: string, usuario: string, clave?: string): Promise<Resultado> {
  const r = await llamarUsuarios({ persona_id: personaId, usuario, ...(clave ? { clave } : {}) });
  if (!r.usuario) return { ok: false, error: r.error ?? 'No se pudo guardar la cuenta. Prueba de nuevo.' };
  // Cambiar la clave cierra las sesiones de esa persona. Si es la propia, se vuelve a entrar con la nueva.
  if (clave && personaId === estado.yo?.id) await entrarCon(r.usuario, clave);
  await releerMaestra('personas');
  return { ok: true, id: personaId };
}

export async function guardarMaestra<T extends NombreMaestra>(tabla: T, id: string | null, valores: Partial<Maestras[T][number]>): Promise<Resultado> {
  const fila: Record<string, unknown> = valores;
  const consulta = id ? sb().from(tabla).update(fila).eq('id', id) : sb().from(tabla).insert(fila);
  const { data, error, status } = await consulta.select().maybeSingle();
  if (error || !data) return { ok: false, error: explicar(error, status) };
  if (CON_INICIAL.includes(tabla)) {
    await releerMaestra(tabla);
  } else {
    const lista = estado[tabla] as { id: string; orden: number; nombre: string }[];
    const nueva = [...lista.filter((x) => x.id !== data.id), data].sort(
      (a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'),
    );
    poner({ [tabla]: nueva } as Partial<Estado>);
  }
  return { ok: true, id: data.id as string };
}

export async function eliminarMaestra(tabla: NombreMaestra, id: string): Promise<Resultado> {
  const { data, error, status } = await sb().from(tabla).delete().eq('id', id).select('id').maybeSingle();
  if (error || !data) return { ok: false, error: explicar(error, status) };
  poner({ [tabla]: (estado[tabla] as { id: string }[]).filter((x) => x.id !== id) } as Partial<Estado>);
  return { ok: true, id };
}

/** Deja la lista en el orden recibido; solo toca las filas que cambian de lugar. */
export async function reordenarMaestra(tabla: NombreMaestra, ids: string[]): Promise<Resultado> {
  const antes = estado[tabla] as { id: string; orden: number }[];
  const nuevas = ids.map((id, i) => ({ ...antes.find((x) => x.id === id)!, orden: (i + 1) * 10 }));
  poner({ [tabla]: [...nuevas, ...antes.filter((x) => !ids.includes(x.id))] } as Partial<Estado>);
  const movidas = nuevas.filter((n) => antes.find((x) => x.id === n.id)!.orden !== n.orden);
  const respuestas = await Promise.all(movidas.map((n) => sb().from(tabla).update({ orden: n.orden }).eq('id', n.id)));
  const mala = respuestas.find((r) => r.error);
  if (!mala) return { ok: true, id: '' };
  await releerMaestra(tabla);
  return { ok: false, error: explicar(mala.error, mala.status) };
}
