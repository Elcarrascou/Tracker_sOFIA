'use client';

import Link from 'next/link';
import { Check, CircleAlert } from 'lucide-react';
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { cambiarTarea, porId, useAlmacen } from '@/lib/almacen';
import { MESES, diferenciaDias, fechaCorta, lunesDe, primeroDelMes, sumarDias } from '@/lib/fechas';
import { mayusculaInicial } from '@/lib/texto';
import type { Tarea } from '@/lib/tipos';
import { abrirTarea } from '@/lib/ui';
import { desplazar, rango } from '@/lib/vistas';
import { ChipFecha, Punto } from './Chips';
import { Segmento } from './Segmento';
import { Seccion, Vacio } from './Tareas';

export interface GrupoGantt {
  id: string;
  nombre: string;
  color: string;
  href?: string;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
  tareas: Tarea[];
}

const ESCALAS = { semanas: 24, meses: 8 } as const;
type Escala = keyof typeof ESCALAS;

const ALTO_FILA = 'h-9 pointer-coarse:h-11';
const COLUMNA = 'sticky left-0 z-2 w-(--nombre) shrink-0 bg-white';

interface FilaGantt {
  tarea: Tarea;
  hija: boolean;
}

/** Cada tarea seguida de sus subtareas, por fecha. Solo las que tienen algo que mostrar en el tiempo. */
function filasDe(tareas: Tarea[]): FilaGantt[] {
  const ids = new Set(tareas.map((t) => t.id));
  const hijas = new Map<string, Tarea[]>();
  const raices: Tarea[] = [];
  for (const t of tareas) {
    if (t.padre_id && ids.has(t.padre_id)) hijas.set(t.padre_id, [...(hijas.get(t.padre_id) ?? []), t]);
    else raices.push(t);
  }
  const inicio = (t: Tarea) => rango(t)?.desde ?? '9999';
  const porInicio = (a: Tarea, b: Tarea) =>
    inicio(a).localeCompare(inicio(b)) || a.creado_en.localeCompare(b.creado_en);
  const primera = (t: Tarea) =>
    [t, ...(hijas.get(t.id) ?? [])].map(inicio).reduce((a, b) => (a < b ? a : b));

  return raices
    .filter((t) => primera(t) !== '9999')
    .sort((a, b) => primera(a).localeCompare(primera(b)) || porInicio(a, b))
    .flatMap((t) => [
      { tarea: t, hija: false },
      ...(hijas.get(t.id) ?? [])
        .filter((h) => rango(h))
        .sort(porInicio)
        .map((h) => ({ tarea: h, hija: true })),
    ]);
}

export function Gantt({
  grupos,
  leyenda = [],
  filtros,
}: {
  grupos: GrupoGantt[];
  leyenda?: { nombre: string; color: string }[];
  filtros?: ReactNode;
}) {
  const e = useAlmacen();
  const { hoy } = e;
  const [escala, setEscala] = useState<Escala>('semanas');
  const px = ESCALAS[escala];
  const caja = useRef<HTMLDivElement>(null);
  const esquina = useRef<HTMLDivElement>(null);
  const desplazado = useRef(0);
  const dibujado = useRef<{ inicio: string; px: number } | null>(null);
  const ayuda = useId();

  const conFilas = useMemo(
    () => grupos.map((g) => ({ ...g, filas: filasDe(g.tareas) })).filter((g) => g.filas.length > 0),
    [grupos],
  );
  const sinFecha = useMemo(
    () =>
      grupos.flatMap((g) =>
        g.tareas.filter((t) => !rango(t) && !t.completada_en).map((t) => ({ tarea: t, grupo: g })),
      ),
    [grupos],
  );

  const { inicio, dias } = useMemo(() => {
    let desde = sumarDias(hoy, -14);
    let hasta = sumarDias(hoy, 56);
    for (const g of conFilas) {
      const tramos = g.filas.map((f) => rango(f.tarea));
      if (g.fecha_inicio) tramos.push({ desde: g.fecha_inicio, hasta: g.fecha_inicio });
      if (g.fecha_fin) tramos.push({ desde: g.fecha_fin, hasta: g.fecha_fin });
      for (const r of tramos) {
        if (!r) continue;
        if (r.desde < desde) desde = r.desde;
        const cierre = sumarDias(r.hasta, 14);
        if (cierre > hasta) hasta = cierre;
      }
    }
    const minimo = sumarDias(hoy, -365);
    const maximo = sumarDias(hoy, 730);
    const primero = lunesDe(desde < minimo ? minimo : desde);
    return { inicio: primero, dias: diferenciaDias(primero, hasta > maximo ? maximo : hasta) + 1 };
  }, [conFilas, hoy]);

  const ancho = dias * px;
  const xHoy = diferenciaDias(inicio, hoy) * px + px / 2;
  const hayBarras = conFilas.length > 0;

  const cuarto = () => ((caja.current?.clientWidth ?? 0) - (esquina.current?.offsetWidth ?? 0)) * 0.25;

  // Al cambiar la escala o crecer el rango, la fecha que se estaba mirando no se mueve.
  useLayoutEffect(() => {
    const c = caja.current;
    if (!c) {
      dibujado.current = null;
      return;
    }
    const antes = dibujado.current;
    if (antes) {
      const dia = (desplazado.current + cuarto()) / antes.px + diferenciaDias(inicio, antes.inicio);
      c.scrollLeft = dia * px - cuarto();
    } else {
      c.scrollLeft = xHoy - cuarto();
    }
    desplazado.current = c.scrollLeft;
    dibujado.current = { inicio, px };
  }, [inicio, px, xHoy, hayBarras]);

  const irAHoy = () => {
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    caja.current?.scrollTo({ left: xHoy - cuarto(), behavior: suave ? 'smooth' : 'auto' });
  };

  const meses = useMemo(() => {
    const lista: { clave: string; nombre: string; ancho: number }[] = [];
    const fin = sumarDias(inicio, dias);
    let desde = inicio;
    while (desde < fin) {
      const siguiente = primeroDelMes(desde, 1);
      const hasta = siguiente < fin ? siguiente : fin;
      const mes = MESES[Number(desde.slice(5, 7)) - 1] ?? '';
      lista.push({
        clave: desde,
        nombre: `${mayusculaInicial(mes)} ${desde.slice(0, 4)}`,
        ancho: diferenciaDias(desde, hasta) * px,
      });
      desde = hasta;
    }
    return lista;
  }, [inicio, dias, px]);
  const semanas = Array.from({ length: Math.ceil(dias / 7) }, (_, i) => i * 7);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        {filtros}
        {hayBarras && (
          <div className="flex items-center gap-1 md:ml-auto">
            <Segmento
              etiqueta="Escala"
              valor={escala}
              opciones={[
                { id: 'semanas', nombre: 'Semanas' },
                { id: 'meses', nombre: 'Meses' },
              ]}
              alCambiar={setEscala}
            />
            <button type="button" className="boton boton-texto" onClick={irAHoy}>
              Ir a hoy
            </button>
          </div>
        )}
      </div>

      {hayBarras ? (
        <>
          <p id={ayuda} className="sr-only">
            Flechas izquierda y derecha mueven la tarea un día. Con Mayúsculas cambian la fecha de término. Enter
            abre la tarea.
          </p>
          <div
            ref={caja}
            role="region"
            aria-label="Cronograma"
            tabIndex={0}
            onScroll={(ev) => {
              desplazado.current = ev.currentTarget.scrollLeft;
            }}
            className="isolate max-h-[70dvh] overflow-auto rounded-medio border border-linea bg-white [--nombre:9rem] md:max-h-[calc(100dvh-14rem)] md:[--nombre:16rem]"
          >
            <div className="relative" style={{ width: `calc(var(--nombre) + ${ancho}px)` }}>
              <div className="sticky top-0 z-3 flex border-b border-linea bg-white" aria-hidden>
                <div ref={esquina} className={`${COLUMNA} border-r border-linea`} />
                <div>
                  <div className="flex h-7">
                    {meses.map((m) => (
                      <div key={m.clave} className="shrink-0 border-l border-linea first:border-l-0" style={{ width: m.ancho }}>
                        <span className="sticky left-(--nombre) inline-block max-w-full truncate px-2 pt-1.5 text-xs font-semibold text-tinta-2">
                          {m.nombre}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="relative h-6">
                    {semanas.map((d) => (
                      <span
                        key={d}
                        className="absolute top-0.5 pl-1.5 text-xs tabular-nums text-tinta-3"
                        style={{ left: d * px }}
                      >
                        {Number(sumarDias(inicio, d).slice(8))}
                      </span>
                    ))}
                    <span
                      className="absolute top-0 -translate-x-1/2 rounded-chico bg-tinta px-1.5 py-px text-xs font-semibold text-white"
                      style={{ left: xHoy }}
                    >
                      Hoy
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative pb-2">
                <div className="absolute inset-y-0 left-(--nombre)" aria-hidden>
                  {semanas.map((d) => (
                    <div key={d} className="absolute inset-y-0 w-px bg-linea-2" style={{ left: d * px }} />
                  ))}
                  <div className="absolute inset-y-0 z-1 w-px bg-tinta" style={{ left: xHoy }} />
                </div>

                {conFilas.map((g) => (
                  <section key={g.id} aria-label={g.nombre} className="relative pt-1.5">
                    <div className={`flex ${ALTO_FILA}`}>
                      <h3 className={`${COLUMNA} flex items-center gap-2 border-r border-linea px-3 text-sm font-semibold`}>
                        <Punto color={g.color} />
                        {g.href ? (
                          <Link href={g.href} className="min-w-0 truncate hover:underline" title={g.nombre}>
                            {g.nombre}
                          </Link>
                        ) : (
                          <span className="min-w-0 truncate" title={g.nombre}>
                            {g.nombre}
                          </span>
                        )}
                      </h3>
                      <PlazoProyecto grupo={g} inicio={inicio} dias={dias} px={px} />
                    </div>
                    <ul>
                      {g.filas.map(({ tarea, hija }) => (
                        <li key={tarea.id} className={`group/fila flex ${ALTO_FILA}`}>
                          <div className={`${COLUMNA} border-r border-linea group-hover/fila:bg-realce`}>
                            <button
                              type="button"
                              title={tarea.titulo}
                              onClick={() => abrirTarea(tarea.id)}
                              className={`flex h-full w-full items-center pr-2 text-left text-sm ${hija ? 'pl-11 max-md:pl-8' : 'pl-7 max-md:pl-5'} ${tarea.completada_en ? 'text-tinta-3' : ''}`}
                            >
                              <span className="truncate">{tarea.titulo}</span>
                            </button>
                          </div>
                          <div className="relative" style={{ width: ancho }}>
                            <Barra
                              tarea={tarea}
                              color={g.color}
                              inicio={inicio}
                              dias={dias}
                              px={px}
                              ayuda={ayuda}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          </div>

          {leyenda.length > 1 && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-2" aria-label="Colores por categoría">
              {leyenda.map((l) => (
                <li key={l.nombre} className="flex items-center gap-1.5">
                  <Punto color={l.color} />
                  {l.nombre}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Vacio titulo="Todavía no hay nada en el tiempo">
          Ponle fecha a una tarea y aparece aquí como una barra que puedes mover.
        </Vacio>
      )}

      {sinFecha.length > 0 && (
        <div className="mt-8">
          <Seccion titulo="Sin fecha" cuenta={sinFecha.length}>
            <ul className="divide-y divide-linea-2">
              {sinFecha.map(({ tarea, grupo }) => (
                <li key={tarea.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                  <button
                    type="button"
                    onClick={() => abrirTarea(tarea.id)}
                    className="min-w-0 flex-1 basis-56 text-left hover:underline"
                  >
                    {tarea.titulo}
                  </button>
                  {grupos.length > 1 && (
                    <span className="flex items-center gap-1.5 text-xs text-tinta-3">
                      <Punto color={grupo.color} />
                      {grupo.nombre}
                    </span>
                  )}
                  <ChipFecha
                    nombre={`Fecha límite de ${tarea.titulo}`}
                    valor={null}
                    vacio="Poner fecha"
                    hoy={hoy}
                    alCambiar={(iso) => void cambiarTarea(tarea.id, { fecha_limite: iso })}
                  />
                </li>
              ))}
            </ul>
          </Seccion>
        </div>
      )}
    </div>
  );
}

function PlazoProyecto({ grupo, inicio, dias, px }: { grupo: GrupoGantt; inicio: string; dias: number; px: number }) {
  const { fecha_inicio: desde, fecha_fin: hasta } = grupo;
  if (!desde && !hasta) return null;
  const x = (iso: string) => Math.min(Math.max(diferenciaDias(inicio, iso), 0), dias) * px;
  const unico = desde ?? hasta;
  return (
    <div className="relative" style={{ width: dias * px }}>
      <span className="sr-only">
        {[desde && `Parte el ${fechaCorta(desde)}`, hasta && `termina el ${fechaCorta(hasta)}`]
          .filter(Boolean)
          .join(', ')}
      </span>
      {desde && hasta ? (
        <div
          aria-hidden
          className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-tinta-3"
          style={{ left: x(desde), width: Math.max(3, x(hasta) + px - x(desde)) }}
        />
      ) : (
        unico && (
          <div
            aria-hidden
            className="absolute top-1/2 size-2 -translate-1/2 rotate-45 rounded-[1px] bg-tinta-3"
            style={{ left: x(unico) + px / 2 }}
          />
        )
      )}
    </div>
  );
}

type Modo = 'mover' | 'inicio' | 'fin';

function Barra({
  tarea,
  color,
  inicio,
  dias,
  px,
  ayuda,
}: {
  tarea: Tarea;
  color: string;
  inicio: string;
  dias: number;
  px: number;
  ayuda: string;
}) {
  const e = useAlmacen();
  const [ajuste, setAjuste] = useState<{ modo: Modo; dias: number } | null>(null);
  const [globo, setGlobo] = useState<{ x: number; arriba: number; abajo: number } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const pendiente = useRef<{ modo: Modo; dias: number } | null>(null);
  const arrastre = useRef<{ modo: Modo; x: number } | null>(null);
  const reloj = useRef<number | undefined>(undefined);
  const seMovio = useRef(false);
  const actual = useRef(tarea);
  useEffect(() => {
    actual.current = tarea;
  });

  const poner = (nuevo: { modo: Modo; dias: number } | null) => {
    pendiente.current = nuevo;
    setAjuste(nuevo);
  };
  const guardar = () => {
    window.clearTimeout(reloj.current);
    const p = pendiente.current;
    if (!p) return;
    poner(null);
    const cambio = desplazar(actual.current, p.modo, p.dias);
    if (cambio) void cambiarTarea(actual.current.id, cambio);
  };
  const guardarRef = useRef(guardar);
  useEffect(() => {
    guardarRef.current = guardar;
  });
  useEffect(() => () => guardarRef.current(), []);

  const vista = ajuste ? { ...tarea, ...desplazar(tarea, ajuste.modo, ajuste.dias) } : tarea;
  const r = rango(vista);
  if (!r) return null;

  const lista = tarea.completada_en !== null;
  const d1 = diferenciaDias(inicio, r.desde);
  const d2 = diferenciaDias(inicio, r.hasta) + 1;
  if (d2 <= 0 || d1 >= dias) {
    return (
      <button
        type="button"
        onClick={() => abrirTarea(tarea.id)}
        className="enlace absolute inset-y-0 text-xs"
        style={d2 <= 0 ? { left: 8 } : { right: 8 }}
      >
        {fechaCorta(r.hasta, e.hoy)}
      </button>
    );
  }

  const x = Math.max(0, d1) * px + 1;
  const ancho = Math.max(px, (Math.min(dias, d2) - Math.max(0, d1)) * px) - 2;
  const anchoBoton = Math.max(24, ancho);
  const sobra = (anchoBoton - ancho) / 2;
  const atrasada = !lista && tarea.fecha_limite !== null && tarea.fecha_limite < e.hoy;
  const estado = porId(e.estados, tarea.estado_id);
  const responsable = porId(e.personas, tarea.responsable_id);
  const fechas =
    r.desde === r.hasta
      ? fechaCorta(r.hasta, e.hoy)
      : `${fechaCorta(r.desde, e.hoy)} al ${fechaCorta(r.hasta, e.hoy)}`;

  const mostrarGlobo = () => {
    const b = boton.current?.getBoundingClientRect();
    const c = boton.current?.closest('[role=region]')?.getBoundingClientRect();
    if (!b || !c) return;
    const izquierda = Math.max(b.left, c.left);
    setGlobo({ x: Math.min(izquierda, window.innerWidth - 272), arriba: b.top, abajo: b.bottom });
  };

  const alBajar = (ev: PointerEvent<HTMLButtonElement>) => {
    seMovio.current = false;
    if (lista || ev.pointerType !== 'mouse' || ev.button !== 0) return;
    guardar();
    const modo = ((ev.target as HTMLElement).dataset.modo as Modo | undefined) ?? 'mover';
    arrastre.current = { modo, x: ev.clientX };
    ev.currentTarget.setPointerCapture(ev.pointerId);
  };
  const alMover = (ev: PointerEvent<HTMLButtonElement>) => {
    const a = arrastre.current;
    if (!a) return;
    const n = Math.round((ev.clientX - a.x) / px);
    if (Math.abs(ev.clientX - a.x) > 3) seMovio.current = true;
    if (n !== (pendiente.current?.dias ?? 0)) poner(n === 0 ? null : { modo: a.modo, dias: n });
  };
  const alSoltar = () => {
    if (!arrastre.current) return;
    arrastre.current = null;
    guardar();
  };

  const alTeclear = (ev: KeyboardEvent<HTMLButtonElement>) => {
    if (ev.key === 'Escape' && (pendiente.current || arrastre.current)) {
      ev.stopPropagation();
      arrastre.current = null;
      window.clearTimeout(reloj.current);
      poner(null);
      return;
    }
    if (lista || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.preventDefault();
    const modo: Modo = ev.shiftKey ? 'fin' : 'mover';
    if (pendiente.current && pendiente.current.modo !== modo) guardar();
    const n = (pendiente.current?.dias ?? 0) + (ev.key === 'ArrowRight' ? 1 : -1);
    poner(n === 0 ? null : { modo, dias: n });
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => guardarRef.current(), 700);
  };

  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-label={[
          tarea.titulo,
          fechas,
          responsable?.nombre ?? 'sin responsable',
          estado?.nombre,
          atrasada ? 'atrasada' : null,
        ]
          .filter(Boolean)
          .join(', ')}
        aria-describedby={lista ? undefined : ayuda}
        className={`absolute inset-y-0 flex touch-manipulation items-center select-none ${lista ? '' : 'cursor-grab active:cursor-grabbing'}`}
        style={{ left: x - sobra, width: anchoBoton, paddingInline: sobra }}
        onClick={() => {
          if (seMovio.current) seMovio.current = false;
          else abrirTarea(tarea.id);
        }}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={() => {
          arrastre.current = null;
          poner(null);
        }}
        onPointerEnter={(ev) => {
          if (ev.pointerType === 'mouse') mostrarGlobo();
        }}
        onPointerLeave={() => setGlobo(null)}
        onFocus={(ev) => {
          if (ev.currentTarget.matches(':focus-visible')) mostrarGlobo();
        }}
        onBlur={() => {
          setGlobo(null);
          guardar();
        }}
        onKeyDown={alTeclear}
      >
        <span
          className="relative block h-4 w-full rounded-[4px]"
          style={{ background: lista ? `color-mix(in srgb, ${color} 35%, white)` : color }}
        >
          {!lista && ancho >= 24 && (
            <>
              <span data-modo="inicio" className="absolute -inset-y-2 left-0 w-1.5 cursor-ew-resize" />
              <span data-modo="fin" className="absolute -inset-y-2 right-0 w-1.5 cursor-ew-resize" />
            </>
          )}
        </span>
      </button>
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 flex items-center gap-1 text-xs whitespace-nowrap ${atrasada ? 'font-semibold text-rojo-fuerte' : 'text-tinta-2'}`}
        style={{ left: x + ancho + 6 }}
      >
        {ajuste ? (
          <span className="font-semibold text-tinta">{fechas}</span>
        ) : atrasada ? (
          <>
            <CircleAlert className="size-3.5" /> Atrasada
          </>
        ) : lista ? (
          <>
            <Check className="size-3.5" /> {estado?.nombre}
          </>
        ) : estado?.tipo === 'bloqueada' ? (
          estado.nombre
        ) : null}
      </span>
      <span className="sr-only" aria-live="polite">
        {ajuste ? fechas : ''}
      </span>
      {globo &&
        !ajuste &&
        createPortal(
          <div
            aria-hidden
            className="pointer-events-none fixed z-(--z-aviso) w-64 rounded-medio bg-tinta px-3 py-2 text-sm text-white shadow-aviso"
            style={
              globo.abajo + 120 > window.innerHeight
                ? { left: globo.x, bottom: window.innerHeight - globo.arriba + 4 }
                : { left: globo.x, top: globo.abajo + 4 }
            }
          >
            <p className="line-clamp-3 font-semibold">{tarea.titulo}</p>
            <p className="mt-0.5 text-white/85">{fechas}</p>
            <p className="text-white/85">
              {responsable?.nombre ?? 'Sin responsable'} · {estado?.nombre}
              {atrasada ? ' · Atrasada' : ''}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
