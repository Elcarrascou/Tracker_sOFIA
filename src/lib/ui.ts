'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useAlmacen, type Estado } from './almacen';
import type { Ajuste } from './captura';
import { indexar, type Indice } from './clasificador';

/** Ancho desde el que hay barra lateral y el detalle convive con la lista. */
export const ESCRITORIO = '(min-width: 48rem)';

/** Valor compartido entre componentes sin contexto; si lleva clave, sobrevive a recargar la página. */
function caja<T>(inicial: T, clave?: string) {
  let valor = inicial;
  let leido = !clave;
  const oyentes = new Set<() => void>();
  const leer = () => {
    if (!leido) {
      leido = true;
      try {
        const guardado = localStorage.getItem(clave!);
        if (guardado) valor = JSON.parse(guardado) as T;
      } catch {
        // Sin almacenamiento local se parte del valor inicial.
      }
    }
    return valor;
  };
  return {
    leer,
    poner(nuevo: T) {
      leer();
      valor = nuevo;
      if (clave) {
        try {
          localStorage.setItem(clave, JSON.stringify(nuevo));
        } catch {
          // Queda solo en memoria.
        }
      }
      for (const avisar of oyentes) avisar();
    },
    usar: () =>
      useSyncExternalStore(
        useCallback((f: () => void) => {
          oyentes.add(f);
          return () => void oyentes.delete(f);
        }, []),
        leer,
        () => inicial,
      ),
  };
}

export interface Borrador {
  texto: string;
  ajustes: Ajuste[];
}

export const borrador = caja<Borrador>({ texto: '', ajustes: [] }, 'al-dia:borrador');
export const hojaAnotar = caja(false);
/** De quién se muestran las tareas: 'yo', 'todos' o el id de una persona. */
export const deQuien = caja<string>('yo', 'al-dia:de-quien');

export interface PedidoProyecto {
  /** Proyecto que se edita; null crea uno. */
  id: string | null;
  nombre?: string;
  alGuardar?: (id: string) => void;
}
export const dialogoProyecto = caja<PedidoProyecto | null>(null);

/** Abre una tarea en el panel sin recargar ni perder la posición de la lista. */
export function abrirTarea(id: string | null) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('tarea', id);
  else url.searchParams.delete('tarea');
  // Cambiar de tarea con el panel abierto no llena el historial.
  const cambio = id && new URLSearchParams(location.search).has('tarea');
  history[cambio || !id ? 'replaceState' : 'pushState'](null, '', url);
}

export function useMedia(consulta: string): boolean {
  return useSyncExternalStore(
    useCallback(
      (f) => {
        const m = matchMedia(consulta);
        m.addEventListener('change', f);
        return () => m.removeEventListener('change', f);
      },
      [consulta],
    ),
    () => matchMedia(consulta).matches,
    () => false,
  );
}

let ultimo: { partes: unknown[]; indice: Indice } | null = null;

/** Índice del clasificador; se comparte entre la captura y «Por clasificar». */
export function useIndice(): Indice {
  const e = useAlmacen();
  return useMemo(() => indiceDe(e), [e]);
}

function indiceDe(e: Estado): Indice {
  const partes = [e.personas, e.estados, e.prioridades, e.tipos, e.categorias, e.contrapartes, e.proyectos, e.tareas];
  if (!ultimo || partes.some((p, i) => p !== ultimo!.partes[i])) {
    ultimo = { partes, indice: indexar(e, e.tareas.values()) };
  }
  return ultimo.indice;
}
