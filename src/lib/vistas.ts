import { diaLocal, sumarDias } from './fechas';
import { normalizar } from './texto';
import type { Prioridad, Proyecto, Tarea } from './tipos';

export type Tareas = ReadonlyMap<string, Tarea>;

export interface Grupo {
  clave: 'atrasadas' | 'hoy' | 'semana' | 'despues' | 'sin_fecha' | 'terminadas';
  titulo: string;
  tareas: Tarea[];
}

/** Primero lo que vence antes, después lo más urgente y al final lo más antiguo. */
export function comparar(prioridades: readonly Prioridad[]) {
  const peso = new Map(prioridades.map((p, i) => [p.id, i]));
  return (a: Tarea, b: Tarea) =>
    (a.fecha_limite ?? '9999').localeCompare(b.fecha_limite ?? '9999') ||
    (peso.get(a.prioridad_id) ?? 0) - (peso.get(b.prioridad_id) ?? 0) ||
    a.creado_en.localeCompare(b.creado_en) ||
    a.id.localeCompare(b.id);
}

/**
 * Tareas abiertas que calzan con el filtro. Una subtarea aparece por su cuenta solo cuando
 * no se vería dentro de su tarea, o cuando tiene su propia fecha.
 */
export function abiertas(tareas: Tareas, filtro: (t: Tarea) => boolean): Tarea[] {
  const calza = (t: Tarea | undefined) => !!t && !t.completada_en && filtro(t);
  const salida: Tarea[] = [];
  for (const t of tareas.values()) {
    if (!calza(t)) continue;
    if (t.padre_id && !t.fecha_limite && calza(tareas.get(t.padre_id))) continue;
    salida.push(t);
  }
  return salida;
}

export function agruparPorFecha(tareas: Tareas, filtro: (t: Tarea) => boolean, hoy: string, prioridades: readonly Prioridad[]): Grupo[] {
  const grupos: Grupo[] = [
    { clave: 'atrasadas', titulo: 'Atrasadas', tareas: [] },
    { clave: 'hoy', titulo: 'Para hoy', tareas: [] },
    { clave: 'semana', titulo: 'Próximos 7 días', tareas: [] },
    { clave: 'despues', titulo: 'Más adelante', tareas: [] },
    { clave: 'sin_fecha', titulo: 'Sin fecha', tareas: [] },
    { clave: 'terminadas', titulo: 'Terminadas hoy', tareas: [] },
  ];
  const semana = sumarDias(hoy, 7);
  for (const t of abiertas(tareas, filtro)) {
    const f = t.fecha_limite;
    const i = !f ? 4 : f < hoy ? 0 : f === hoy ? 1 : f <= semana ? 2 : 3;
    grupos[i]!.tareas.push(t);
  }
  for (const t of tareas.values()) {
    if (t.completada_en && filtro(t) && diaLocal(t.completada_en) === hoy) grupos[5]!.tareas.push(t);
  }
  const orden = comparar(prioridades);
  for (const g of grupos) g.tareas.sort(orden);
  grupos[5]!.tareas.sort((a, b) => b.completada_en!.localeCompare(a.completada_en!));
  return grupos.filter((g) => g.tareas.length);
}

export const porClasificar = (tareas: Tareas) =>
  [...tareas.values()]
    .filter((t) => !t.proyecto_id && !t.padre_id && !t.completada_en)
    .sort((a, b) => b.creado_en.localeCompare(a.creado_en));

/** Subtareas de cada tarea, en el orden en que se anotaron. */
export function hijasPorPadre(tareas: Tareas): Map<string, Tarea[]> {
  const mapa = new Map<string, Tarea[]>();
  for (const t of tareas.values()) {
    if (!t.padre_id) continue;
    const lista = mapa.get(t.padre_id);
    if (lista) lista.push(t);
    else mapa.set(t.padre_id, [t]);
  }
  for (const lista of mapa.values()) lista.sort((a, b) => a.creado_en.localeCompare(b.creado_en) || a.id.localeCompare(b.id));
  return mapa;
}

export interface Avance {
  total: number;
  terminadas: number;
  atrasadas: number;
  porcentaje: number;
}

/**
 * Avance por proyecto contando tareas. Una subtarea cuenta solo si quedó abierta con su tarea ya lista:
 * si no, el proyecto diría que está completo. Incluye lo terminado que ya no se carga.
 */
export function avances(tareas: Tareas, antiguas: ReadonlyMap<string, number>, hoy: string): Map<string, Avance> {
  const mapa = new Map<string, Avance>();
  const de = (id: string) => {
    let a = mapa.get(id);
    if (!a) mapa.set(id, (a = { total: 0, terminadas: 0, atrasadas: 0, porcentaje: 0 }));
    return a;
  };
  for (const [id, total] of antiguas) {
    const a = de(id);
    a.total += total;
    a.terminadas += total;
  }
  for (const t of tareas.values()) {
    if (!t.proyecto_id) continue;
    if (t.padre_id) {
      const padre = tareas.get(t.padre_id);
      if (t.completada_en || (padre && !padre.completada_en)) continue;
    }
    const a = de(t.proyecto_id);
    a.total++;
    if (t.completada_en) a.terminadas++;
    else if (t.fecha_limite && t.fecha_limite < hoy) a.atrasadas++;
  }
  for (const a of mapa.values()) a.porcentaje = a.total ? Math.floor((a.terminadas / a.total) * 100) : 0;
  return mapa;
}

/** Todas las palabras deben aparecer en el título, el proyecto, el responsable o la contraparte. */
export function buscarTareas(tareas: Tareas, consulta: string, contexto: (t: Tarea) => string): Tarea[] {
  const partes = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (!partes.length) return [];
  return [...tareas.values()]
    .filter((t) => {
      const donde = normalizar(`${t.titulo} ${contexto(t)}`);
      return partes.every((p) => donde.includes(p));
    })
    .sort((a, b) => Number(!!a.completada_en) - Number(!!b.completada_en) || b.creado_en.localeCompare(a.creado_en));
}

/** Rango que ocupa una tarea en el cronograma; sin ninguna fecha no aparece. */
export function rango(t: Pick<Tarea, 'fecha_inicio' | 'fecha_limite'>): { desde: string; hasta: string } | null {
  const desde = t.fecha_inicio ?? t.fecha_limite;
  const hasta = t.fecha_limite ?? t.fecha_inicio;
  return desde && hasta ? { desde, hasta } : null;
}

export function proyectosPorCategoria<C extends { id: string; nombre: string }>(proyectos: readonly Proyecto[], categorias: readonly C[]) {
  const grupos = categorias.map((c) => ({ categoria: c as C | null, proyectos: proyectos.filter((p) => p.categoria_id === c.id) }));
  grupos.push({ categoria: null, proyectos: proyectos.filter((p) => !p.categoria_id) });
  return grupos.filter((g) => g.proyectos.length);
}

type Fechas = Pick<Tarea, 'fecha_inicio' | 'fecha_limite'>;

/** Cambia una fecha; si quedan cruzadas, la otra la sigue. */
export function conFecha(t: Fechas, campo: keyof Fechas, valor: string | null): Partial<Fechas> {
  const otro = campo === 'fecha_inicio' ? 'fecha_limite' : 'fecha_inicio';
  const suya = t[otro];
  const cruzadas = !!valor && !!suya && (campo === 'fecha_inicio' ? valor > suya : valor < suya);
  return cruzadas ? { [campo]: valor, [otro]: valor } : { [campo]: valor };
}

/** Mueve la barra completa o uno de sus extremos; null si no cambia nada. */
export function desplazar(t: Fechas, modo: 'mover' | 'inicio' | 'fin', dias: number): Partial<Fechas> | null {
  const r = rango(t);
  if (!r || !dias) return null;
  if (modo === 'mover') {
    const cambio: Partial<Fechas> = {};
    if (t.fecha_inicio) cambio.fecha_inicio = sumarDias(t.fecha_inicio, dias);
    if (t.fecha_limite) cambio.fecha_limite = sumarDias(t.fecha_limite, dias);
    return cambio;
  }
  let { desde, hasta } = r;
  if (modo === 'inicio') {
    desde = sumarDias(desde, dias);
    if (desde > hasta) desde = hasta;
  } else {
    hasta = sumarDias(hasta, dias);
    if (hasta < desde) hasta = desde;
  }
  return desde === r.desde && hasta === r.hasta ? null : { fecha_inicio: desde, fecha_limite: hasta };
}

/** "Mías" incluye lo que anoté y todavía no tiene a nadie a cargo. */
export function esDe(valor: string, yo: string | undefined): (t: Pick<Tarea, 'responsable_id' | 'creada_por'>) => boolean {
  if (valor === 'todos') return () => true;
  if (valor === 'yo') return (t) => t.responsable_id === yo || (!t.responsable_id && t.creada_por === yo);
  return (t) => t.responsable_id === valor;
}
