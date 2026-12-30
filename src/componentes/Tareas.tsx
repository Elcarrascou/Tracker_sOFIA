'use client';

import { AlignLeft, Building2, CircleAlert, CloudOff, Flag, ListTree, MessageSquare, Tag } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useMemo, type ReactNode } from 'react';
import { marcar, porId, useAlmacen, type Estado } from '@/lib/almacen';
import { diaLocal, fechaRelativa } from '@/lib/fechas';
import type { Tarea } from '@/lib/tipos';
import { abrirTarea } from '@/lib/ui';
import { hijasPorPadre } from '@/lib/vistas';
import { Avatar, Punto } from './Chips';

export function Casilla({ tarea }: { tarea: Tarea }) {
  const lista = !!tarea.completada_en;
  return (
    <label className="relative z-1 -m-2 grid size-9 shrink-0 cursor-pointer place-items-center pointer-coarse:-m-3 pointer-coarse:size-11">
      <input
        type="checkbox"
        className="casilla"
        checked={lista}
        onChange={(ev) => marcar(tarea, ev.target.checked)}
        aria-label={lista ? `Reabrir «${tarea.titulo}»` : `Marcar como lista «${tarea.titulo}»`}
      />
    </label>
  );
}

export function FechaDeTarea({ tarea, hoy }: { tarea: Tarea; hoy: string }) {
  if (tarea.completada_en) {
    return (
      <span className="text-xs whitespace-nowrap text-tinta-3">
        <span className="sr-only">Terminada: </span>
        {fechaRelativa(diaLocal(tarea.completada_en), hoy)}
      </span>
    );
  }
  const { fecha_limite: vence, fecha_inicio: parte } = tarea;
  if (vence && vence < hoy) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-rojo-fuerte">
        <CircleAlert aria-hidden className="size-3.5" />
        <span className="sr-only">Atrasada, vencía: </span>
        {fechaRelativa(vence, hoy)}
      </span>
    );
  }
  if (vence) {
    return (
      <span className={`text-xs whitespace-nowrap ${vence === hoy ? 'font-semibold' : 'text-tinta-2'}`}>
        <span className="sr-only">Vence: </span>
        {fechaRelativa(vence, hoy)}
      </span>
    );
  }
  if (parte) {
    return <span className="text-xs whitespace-nowrap text-tinta-2">Desde {fechaRelativa(parte, hoy).toLocaleLowerCase('es')}</span>;
  }
  return null;
}

function Dato({ icono, etiqueta, children }: { icono: ReactNode; etiqueta?: string; children?: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      {icono}
      {etiqueta && <span className="sr-only">{etiqueta}</span>}
      {children !== undefined && <span className="truncate">{children}</span>}
    </span>
  );
}

function Datos({ tarea, e, hijas, mostrarProyecto }: { tarea: Tarea; e: Estado; hijas: readonly Tarea[]; mostrarProyecto: boolean }) {
  const proyecto = porId(e.proyectos, tarea.proyecto_id);
  const categoria = porId(e.categorias, proyecto?.categoria_id);
  const estado = porId(e.estados, tarea.estado_id);
  const prioridad = porId(e.prioridades, tarea.prioridad_id);
  const tipo = porId(e.tipos, tarea.tipo_id);
  const contraparte = porId(e.contrapartes, tarea.contraparte_id);
  const madre = tarea.padre_id ? e.tareas.get(tarea.padre_id) : undefined;
  const enCola = e.cola.some((f) => f.id === tarea.id);
  const lista = !!tarea.completada_en;
  const icono = 'size-3.5 shrink-0';

  const datos: ReactNode[] = [];
  if (enCola) {
    datos.push(
      <Dato key="cola" icono={<CloudOff aria-hidden className={icono} />}>
        Sin enviar
      </Dato>,
    );
  }
  if (mostrarProyecto) {
    datos.push(
      <Dato key="proyecto" icono={<Punto color={categoria?.color} />}>
        {proyecto?.nombre ?? 'Por clasificar'}
      </Dato>,
    );
  }
  if (mostrarProyecto && madre) datos.push(<span key="madre" className="truncate">de «{madre.titulo}»</span>);
  if (!lista && estado && !estado.es_inicial) {
    datos.push(
      <Dato key="estado" icono={<Punto color={estado.color} />} etiqueta="Estado: ">
        {estado.nombre}
      </Dato>,
    );
  }
  if (!lista && prioridad && !prioridad.es_inicial) {
    datos.push(
      <Dato key="prioridad" icono={<Flag aria-hidden className={icono} style={{ color: prioridad.color }} />} etiqueta="Prioridad: ">
        {prioridad.nombre}
      </Dato>,
    );
  }
  if (tipo && !tipo.es_inicial) {
    datos.push(
      <Dato key="tipo" icono={<Tag aria-hidden className={icono} style={{ color: tipo.color }} />} etiqueta="Tipo: ">
        {tipo.nombre}
      </Dato>,
    );
  }
  if (contraparte) {
    datos.push(
      <Dato key="contraparte" icono={<Building2 aria-hidden className={icono} />} etiqueta="Con: ">
        {contraparte.nombre}
      </Dato>,
    );
  }
  if (hijas.length > 0) {
    datos.push(
      <Dato key="hijas" icono={<ListTree aria-hidden className={icono} />} etiqueta="Subtareas listas: ">
        {hijas.filter((h) => h.completada_en).length}/{hijas.length}
      </Dato>,
    );
  }
  if (tarea.comentarios > 0) {
    datos.push(
      <Dato key="comentarios" icono={<MessageSquare aria-hidden className={icono} />} etiqueta="Comentarios: ">
        {tarea.comentarios}
      </Dato>,
    );
  }
  if (tarea.tiene_detalle) {
    datos.push(<Dato key="detalle" icono={<AlignLeft aria-hidden className={icono} />} etiqueta="Tiene detalle" />);
  }
  if (datos.length === 0) return null;
  return <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-tinta-2">{datos}</div>;
}

const SIN_HIJAS: readonly Tarea[] = [];

export function Fila({
  tarea,
  hijas = SIN_HIJAS,
  mostrarProyecto = true,
  mostrarPersona = true,
  abierta = false,
}: {
  tarea: Tarea;
  hijas?: readonly Tarea[];
  mostrarProyecto?: boolean;
  mostrarPersona?: boolean;
  abierta?: boolean;
}) {
  const e = useAlmacen();
  const lista = !!tarea.completada_en;
  const persona = porId(e.personas, tarea.responsable_id);
  return (
    <div
      data-abierta={abierta || undefined}
      className="relative flex items-start gap-3 rounded-chico px-2 py-2.5 hover:bg-realce data-abierta:bg-fondo"
    >
      <Casilla tarea={tarea} />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => abrirTarea(tarea.id)}
          aria-current={abierta || undefined}
          className={`block w-full text-left leading-snug wrap-anywhere after:absolute after:inset-0 ${lista ? 'text-tinta-3 line-through' : 'font-medium'}`}
        >
          {tarea.titulo}
        </button>
        <Datos tarea={tarea} e={e} hijas={hijas} mostrarProyecto={mostrarProyecto} />
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <FechaDeTarea tarea={tarea} hoy={e.hoy} />
        {mostrarPersona && <Avatar persona={persona} />}
      </div>
    </div>
  );
}

/** Lista de tareas. Con `anidar`, cada tarea lleva sus subtareas debajo. */
export function ListaTareas({
  tareas,
  mostrarProyecto,
  mostrarPersona,
  anidar = false,
}: {
  tareas: readonly Tarea[];
  mostrarProyecto?: boolean;
  mostrarPersona?: boolean;
  anidar?: boolean;
}) {
  const e = useAlmacen();
  const abierta = useSearchParams().get('tarea');
  const porPadre = useMemo(() => hijasPorPadre(e.tareas), [e.tareas]);
  return (
    <ul className="-mx-2 divide-y divide-linea-2">
      {tareas.map((t) => {
        const hijas = porPadre.get(t.id) ?? SIN_HIJAS;
        return (
          <li key={t.id}>
            <Fila tarea={t} hijas={hijas} mostrarProyecto={mostrarProyecto} mostrarPersona={mostrarPersona} abierta={t.id === abierta} />
            {anidar && hijas.length > 0 && (
              <ul className="mb-1.5 pl-8" aria-label={`Subtareas de «${t.titulo}»`}>
                {hijas.map((h) => (
                  <li key={h.id}>
                    <Fila tarea={h} mostrarProyecto={false} mostrarPersona={mostrarPersona} abierta={h.id === abierta} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Seccion({ titulo, cuenta, tono, children }: { titulo: string; cuenta?: number; tono?: 'rojo'; children: ReactNode }) {
  return (
    <section className="mt-7 first:mt-0">
      <h2 className={`mb-1 flex items-baseline gap-2 text-base font-semibold ${tono === 'rojo' ? 'text-rojo-fuerte' : ''}`}>
        {titulo}
        {cuenta !== undefined && <span className="text-sm font-normal text-tinta-3">{cuenta}</span>}
      </h2>
      {children}
    </section>
  );
}

const ANCHOS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-3/4', 'w-1/3'];

export function Esqueleto({ filas = 5 }: { filas?: number }) {
  return (
    <div role="status" className="mt-2">
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} aria-hidden className="flex animate-latir items-center gap-3 border-b border-linea-2 py-4">
          <span className="size-5 rounded-chico bg-linea-2" />
          <span className={`h-3.5 rounded-chico bg-linea-2 ${ANCHOS[i % ANCHOS.length]}`} />
        </div>
      ))}
    </div>
  );
}

export function Vacio({ titulo, children, accion }: { titulo: string; children?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="max-w-[52ch] py-8">
      <p className="text-lg font-semibold text-balance">{titulo}</p>
      {children && <p className="mt-1.5 text-pretty text-tinta-2">{children}</p>}
      {accion && <div className="mt-4 flex flex-wrap gap-2">{accion}</div>}
    </div>
  );
}
