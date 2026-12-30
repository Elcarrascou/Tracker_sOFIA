'use client';

import { Check, Link2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { anotar, avisar, cambiarTarea, eliminarTareas, explicar, marcar, porId, useAlmacen, type Estado } from '@/lib/almacen';
import { fechaCorta, haceCuanto } from '@/lib/fechas';
import { sb } from '@/lib/supabase';
import { separarLineas } from '@/lib/texto';
import type { Actividad, Comentario, Tarea } from '@/lib/tipos';
import { abrirTarea, dialogoProyecto, ESCRITORIO, useMedia } from '@/lib/ui';
import { conFecha, hijasPorPadre } from '@/lib/vistas';
import { gruposContraparte } from './Captura';
import { Avatar, ChipFecha, ChipLista, opcionesDeProyecto, Punto, vigentes } from './Chips';
import { Casilla, FechaDeTarea } from './Tareas';

export function Detalle({ id }: { id: string }) {
  const e = useAlmacen();
  const escritorio = useMedia(ESCRITORIO);
  const panel = useRef<HTMLElement>(null);
  const abridor = useRef<HTMLElement | null>(null);
  const tarea = e.tareas.get(id);

  useEffect(() => {
    const activo = document.activeElement;
    if (activo instanceof HTMLElement && !panel.current?.contains(activo)) abridor.current = activo;
    panel.current?.focus({ preventScroll: true });
    return () => {
      // Solo se devuelve el foco si nadie más lo tomó al cerrar.
      if (document.activeElement === document.body && abridor.current?.isConnected) abridor.current.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const alTeclear = (ev: globalThis.KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented || document.querySelector('dialog[open]')) return;
      abrirTarea(null);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, []);

  return (
    <aside
      ref={panel}
      role="dialog"
      aria-modal={!escritorio}
      aria-label={tarea ? `Tarea: ${tarea.titulo}` : 'Tarea'}
      tabIndex={-1}
      className="fixed inset-0 z-(--z-hoja) flex animate-entrar flex-col bg-white shadow-panel outline-none md:left-auto md:z-(--z-panel) md:w-[28rem]"
    >
      {tarea ? <Contenido tarea={tarea} e={e} /> : <NoEsta />}
    </aside>
  );
}

function Cerrar() {
  return (
    <button type="button" className="icono" onClick={() => abrirTarea(null)}>
      <X aria-hidden className="size-5" />
      <span className="sr-only">Cerrar tarea</span>
    </button>
  );
}

function NoEsta() {
  return (
    <>
      <div className="flex justify-end p-3">
        <Cerrar />
      </div>
      <div className="px-5">
        <h2 className="text-lg font-semibold">Esta tarea no está a la vista</h2>
        <p className="mt-1 text-tinta-2">La eliminaron o se terminó hace más de 90 días. Las terminadas antiguas aparecen en Buscar.</p>
      </div>
    </>
  );
}

/** Texto que se guarda al salir del campo, al ocultar la página o al cerrar el panel. */
function useTexto(valor: string, guardar: (v: string) => Promise<boolean>) {
  const [borrador, setBorrador] = useState<string | null>(null);
  const vivo = useRef({ borrador, valor, guardar });
  useEffect(() => {
    vivo.current = { borrador, valor, guardar };
  });

  const descartar = useCallback(() => {
    vivo.current = { ...vivo.current, borrador: null };
    setBorrador(null);
  }, []);

  const confirmar = useCallback(() => {
    const { borrador: texto, valor: antes, guardar: enviar } = vivo.current;
    if (texto === null) return;
    descartar();
    if (texto === antes) return;
    void enviar(texto).then((ok) => {
      if (!ok) setBorrador((b) => b ?? texto);
    });
  }, [descartar]);

  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') confirmar();
    };
    document.addEventListener('visibilitychange', alOcultar);
    return () => {
      document.removeEventListener('visibilitychange', alOcultar);
      confirmar();
    };
  }, [confirmar]);

  return { texto: borrador ?? valor, sucio: borrador !== null && borrador !== valor, cambiar: setBorrador, confirmar, descartar };
}

/** Alto automático para navegadores sin field-sizing. */
function useAlto(texto: string) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const caja = ref.current;
    if (!caja || CSS.supports('field-sizing', 'content')) return;
    caja.style.height = 'auto';
    caja.style.height = `${caja.scrollHeight}px`;
  }, [texto]);
  return ref;
}

function Contenido({ tarea, e }: { tarea: Tarea; e: Estado }) {
  const { id } = tarea;
  const lista = !!tarea.completada_en;
  const madre = tarea.padre_id ? e.tareas.get(tarea.padre_id) : undefined;
  const autor = porId(e.personas, tarea.creada_por);
  const enCola = e.cola.some((f) => f.id === id);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/?tarea=${id}`);
      avisar('Enlace copiado');
    } catch {
      avisar('No se pudo copiar el enlace', { tono: 'error' });
    }
  };

  return (
    <>
      <div className="flex items-center gap-1 border-b border-linea-2 py-2 pr-2 pl-5">
        <button type="button" className="boton boton-suave" onClick={() => marcar(tarea, !lista)}>
          {lista ? <RotateCcw aria-hidden className="size-4" /> : <Check aria-hidden className="size-4" />}
          {lista ? 'Reabrir' : 'Marcar como lista'}
        </button>
        <span className="flex-1" />
        <button type="button" className="icono" onClick={copiar}>
          <Link2 aria-hidden className="size-4.5" />
          <span className="sr-only">Copiar enlace</span>
        </button>
        <button
          type="button"
          className="icono"
          onClick={() => {
            void eliminarTareas([id], 'Tarea eliminada');
            abrirTarea(null);
          }}
        >
          <Trash2 aria-hidden className="size-4.5" />
          <span className="sr-only">Eliminar tarea</span>
        </button>
        <Cerrar />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        {madre && (
          <button type="button" className="enlace mb-1 max-w-full truncate text-sm" onClick={() => abrirTarea(madre.id)}>
            Parte de «{madre.titulo}»
          </button>
        )}
        <Titulo tarea={tarea} />
        <Campos tarea={tarea} madre={madre} e={e} />
        <Notas tarea={tarea} e={e} />
        {!tarea.padre_id && <Subtareas tarea={tarea} e={e} />}
        <Comentarios tarea={tarea} e={e} enCola={enCola} />
        {!enCola && <Historial tarea={tarea} e={e} />}
        <p className="mt-6 text-sm text-tinta-3">
          {enCola
            ? 'Guardada en este equipo. Se envía cuando vuelva la conexión.'
            : `La anotó ${autor?.nombre ?? 'alguien del equipo'} ${haceCuanto(tarea.creado_en)}.`}
        </p>
      </div>
    </>
  );
}

function Titulo({ tarea }: { tarea: Tarea }) {
  const t = useTexto(tarea.titulo, async (v) => {
    const limpio = v.replace(/\s+/g, ' ').trim();
    return !limpio || limpio === tarea.titulo || cambiarTarea(tarea.id, { titulo: limpio });
  });
  const ref = useAlto(t.texto);
  return (
    <textarea
      ref={ref}
      rows={1}
      maxLength={500}
      aria-label="Título"
      className={`-mx-2 block field-sizing-content w-[calc(100%+1rem)] resize-none rounded-chico border border-transparent px-2 py-1 text-xl leading-snug font-semibold text-balance transition-colors duration-150 hover:border-borde focus:border-tinta-3 focus:outline-none ${tarea.completada_en ? 'text-tinta-2 line-through decoration-1' : ''}`}
      value={t.texto}
      onChange={(ev) => t.cambiar(ev.target.value)}
      onBlur={t.confirmar}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter' && !ev.nativeEvent.isComposing) {
          ev.preventDefault();
          ev.currentTarget.blur();
        } else alEscapar(ev, t);
      }}
    />
  );
}

/** Escape primero descarta lo escrito; recién la segunda vez cierra el panel. */
function alEscapar(ev: KeyboardEvent, t: { sucio: boolean; descartar: () => void }) {
  if (ev.key !== 'Escape' || !t.sucio) return;
  ev.stopPropagation();
  t.descartar();
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid min-h-11 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-2">
      <span className="text-sm text-tinta-2">{etiqueta}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

function Campos({ tarea, madre, e }: { tarea: Tarea; madre: Tarea | undefined; e: Estado }) {
  const { id } = tarea;
  const cambiar = (cambio: Parameters<typeof cambiarTarea>[1]) => void cambiarTarea(id, cambio);
  const una = (opciones: readonly { id: string; nombre: string }[]) => [{ nombre: null, opciones }];
  const proyecto = porId(e.proyectos, tarea.proyecto_id);
  const categoria = porId(e.categorias, proyecto?.categoria_id);
  const responsable = porId(e.personas, tarea.responsable_id);
  const estado = porId(e.estados, tarea.estado_id);

  return (
    <div className="mt-3">
      <Dato etiqueta="Proyecto">
        {tarea.padre_id ? (
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <Punto color={categoria?.color} />
            <span className="truncate">{proyecto?.nombre ?? 'Por clasificar'}</span>
            {madre && <span className="shrink-0 text-tinta-3">(el de su tarea)</span>}
          </span>
        ) : (
          <ChipLista
            nombre="Proyecto"
            valor={tarea.proyecto_id}
            grupos={opcionesDeProyecto(e, tarea.proyecto_id)}
            vacio="Por clasificar"
            ninguno="Por clasificar"
            crear="Nuevo proyecto…"
            icono={<Punto color={categoria?.color} />}
            alElegir={(proyecto_id) => cambiar({ proyecto_id, clasificacion_auto: false })}
            alCrear={() => dialogoProyecto.poner({ id: null, alGuardar: (proyecto_id) => cambiar({ proyecto_id, clasificacion_auto: false }) })}
          />
        )}
      </Dato>
      {tarea.clasificacion_auto && proyecto && !tarea.padre_id && (
        <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-28 text-sm text-tinta-2">
          <span>La clasificó el portal.</span>
          <button type="button" className="enlace" onClick={() => cambiar({ clasificacion_auto: false })}>
            Está bien
          </button>
        </div>
      )}
      <Dato etiqueta="Responsable">
        <ChipLista
          nombre="Responsable"
          valor={tarea.responsable_id}
          grupos={una(vigentes(e.personas, tarea.responsable_id))}
          vacio="Sin responsable"
          ninguno="Sin responsable"
          icono={responsable && <Avatar persona={responsable} />}
          alElegir={(responsable_id) => cambiar({ responsable_id })}
        />
      </Dato>
      <Dato etiqueta="Estado">
        <ChipLista
          nombre="Estado"
          valor={tarea.estado_id}
          grupos={una(vigentes(e.estados, tarea.estado_id))}
          vacio="Estado"
          icono={<Punto color={estado?.color} />}
          alElegir={(v) => v && cambiar({ estado_id: v })}
        />
      </Dato>
      <Dato etiqueta="Inicio">
        <ChipFecha
          nombre="Fecha de inicio"
          valor={tarea.fecha_inicio}
          vacio="Sin fecha"
          hoy={e.hoy}
          alCambiar={(v) => cambiar(conFecha(tarea, 'fecha_inicio', v))}
        />
      </Dato>
      <Dato etiqueta="Vence">
        <ChipFecha
          nombre="Fecha de vencimiento"
          valor={tarea.fecha_limite}
          vacio="Sin fecha"
          hoy={e.hoy}
          alCambiar={(v) => cambiar(conFecha(tarea, 'fecha_limite', v))}
        />
      </Dato>
      <Dato etiqueta="Prioridad">
        <ChipLista
          nombre="Prioridad"
          valor={tarea.prioridad_id}
          grupos={una(vigentes(e.prioridades, tarea.prioridad_id))}
          vacio="Prioridad"
          alElegir={(v) => v && cambiar({ prioridad_id: v })}
        />
      </Dato>
      <Dato etiqueta="Tipo">
        <ChipLista
          nombre="Tipo"
          valor={tarea.tipo_id}
          grupos={una(vigentes(e.tipos, tarea.tipo_id))}
          vacio="Tipo"
          alElegir={(v) => v && cambiar({ tipo_id: v })}
        />
      </Dato>
      <Dato etiqueta="Contraparte">
        <ChipLista
          nombre="Contraparte"
          valor={tarea.contraparte_id}
          grupos={gruposContraparte(e, tarea.contraparte_id)}
          vacio="Sin contraparte"
          ninguno="Sin contraparte"
          alElegir={(contraparte_id) => cambiar({ contraparte_id })}
        />
      </Dato>
    </div>
  );
}

function Notas({ tarea, e }: { tarea: Tarea; e: Estado }) {
  const { id } = tarea;
  const fila = e.cola.find((f) => f.id === id);
  const enCola = !!fila;
  const [leido, setLeido] = useState<string | null>(() => fila?.detalle ?? null);
  const [falla, setFalla] = useState(false);
  const [intento, setIntento] = useState(0);
  const turno = useRef(0);

  // El detalle no viaja en la lista: se lee al abrir y cada vez que la tarea cambia.
  useEffect(() => {
    if (enCola) return;
    const mio = ++turno.current;
    void sb()
      .from('tareas')
      .select('detalle')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (mio !== turno.current) return;
        setFalla(!!error);
        if (data) setLeido(data.detalle as string);
      });
  }, [id, tarea.actualizado_en, enCola, intento]);

  const t = useTexto(leido ?? '', async (v) => {
    const antes = leido;
    turno.current++;
    setLeido(v);
    const ok = await cambiarTarea(id, { detalle: v });
    if (!ok) setLeido(antes);
    return ok;
  });
  const ref = useAlto(t.texto);

  if (leido === null && falla) {
    return (
      <p className="mt-5 text-sm text-tinta-2">
        No se pudo leer el detalle.{' '}
        <button type="button" className="enlace" onClick={() => setIntento((n) => n + 1)}>
          Reintentar
        </button>
      </p>
    );
  }
  return (
    <div className="mt-5">
      <label htmlFor="detalle-tarea" className="font-semibold">
        Detalle
      </label>
      <textarea
        ref={ref}
        id="detalle-tarea"
        rows={3}
        maxLength={10000}
        disabled={leido === null}
        placeholder={leido === null ? 'Cargando…' : 'Contexto, enlaces, acuerdos de la reunión…'}
        className="campo mt-1.5 field-sizing-content min-h-20 w-full resize-none"
        value={t.texto}
        onChange={(ev) => t.cambiar(ev.target.value)}
        onBlur={t.confirmar}
        onKeyDown={(ev) => alEscapar(ev, t)}
      />
    </div>
  );
}

function Subtareas({ tarea, e }: { tarea: Tarea; e: Estado }) {
  const [texto, setTexto] = useState('');
  const hijas = useMemo(() => hijasPorPadre(e.tareas).get(tarea.id) ?? [], [e.tareas, tarea.id]);
  const listas = hijas.filter((h) => h.completada_en).length;

  const agregar = (entrada: string) => {
    const lineas = separarLineas(entrada).map((l) => l.trim().slice(0, 500)).filter(Boolean);
    if (!lineas.length) return false;
    anotar(
      lineas.map((titulo) => ({
        titulo,
        padre_id: tarea.id,
        proyecto_id: tarea.proyecto_id,
        responsable_id: tarea.responsable_id ?? e.yo?.id ?? null,
      })),
    );
    return true;
  };

  return (
    <section className="mt-6">
      <h3 className="font-semibold">
        Subtareas {hijas.length > 0 && <span className="ml-1 text-sm font-normal text-tinta-2">{`${listas} de ${hijas.length}`}</span>}
      </h3>
      {hijas.length > 0 && (
        <ul className="mt-1">
          {hijas.map((h) => (
            <li key={h.id} className="relative flex min-h-11 items-center gap-3 border-b border-linea-2 py-1.5 hover:bg-fondo">
              <Casilla tarea={h} />
              <button
                type="button"
                className={`min-w-0 flex-1 text-left text-sm break-words after:absolute after:inset-0 ${h.completada_en ? 'text-tinta-3 line-through' : ''}`}
                onClick={() => abrirTarea(h.id)}
              >
                {h.titulo}
              </button>
              <FechaDeTarea tarea={h} hoy={e.hoy} />
              {h.responsable_id && <Avatar persona={porId(e.personas, h.responsable_id)} />}
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (agregar(texto)) setTexto('');
        }}
      >
        <input
          className="campo flex-1"
          aria-label="Nueva subtarea"
          placeholder="Agregar subtarea"
          maxLength={500}
          enterKeyHint="done"
          value={texto}
          onChange={(ev) => setTexto(ev.target.value)}
          onPaste={(ev) => {
            const pegado = ev.clipboardData.getData('text');
            if (texto || !/\n/.test(pegado.trim())) return;
            ev.preventDefault();
            agregar(pegado);
          }}
        />
        <button type="submit" className="icono" disabled={!texto.trim()}>
          <Plus aria-hidden className="size-5" />
          <span className="sr-only">Agregar subtarea</span>
        </button>
      </form>
    </section>
  );
}

function Comentarios({ tarea, e, enCola }: { tarea: Tarea; e: Estado; enCola: boolean }) {
  const { id } = tarea;
  const { yo, pulso } = e;
  const [lista, setLista] = useState<Comentario[] | null>(null);
  const [falla, setFalla] = useState(false);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const turno = useRef(0);
  const visto = useRef(-1);

  const leer = useCallback(async () => {
    const mio = ++turno.current;
    const { data, error } = await sb().from('comentarios').select('*').eq('tarea_id', id).order('creado_en');
    if (mio !== turno.current) return;
    setFalla(!!error);
    if (data) setLista(data as Comentario[]);
  }, [id]);

  useEffect(() => {
    if (enCola) return;
    const primera = visto.current < 0;
    const toca = pulso.n !== visto.current && (pulso.tarea === null || pulso.tarea === id);
    visto.current = pulso.n;
    if (primera || toca) void leer();
  }, [enCola, id, pulso, leer]);

  const enviar = async () => {
    const limpio = texto.trim();
    if (!limpio || !yo || enviando) return;
    setEnviando(true);
    const { data, error, status } = await sb().from('comentarios').insert({ tarea_id: id, autor_id: yo.id, texto: limpio }).select().single();
    setEnviando(false);
    if (error) return avisar(explicar(error, status), { tono: 'error' });
    turno.current++;
    setTexto('');
    setLista((l) => [...(l ?? []).filter((c) => c.id !== data.id), data as Comentario]);
  };

  const quitar = async (c: Comentario) => {
    const { error, status } = await sb().from('comentarios').delete().eq('id', c.id);
    if (error) return avisar(explicar(error, status), { tono: 'error' });
    turno.current++;
    setLista((l) => l?.filter((x) => x.id !== c.id) ?? null);
    avisar('Comentario eliminado', {
      accion: {
        texto: 'Deshacer',
        hacer: () =>
          void sb()
            .from('comentarios')
            .insert(c)
            .then(({ error: otro, status: estado }) => (otro ? avisar(explicar(otro, estado), { tono: 'error' }) : leer())),
      },
    });
  };

  const guardar = async (c: Comentario, nuevo: string) => {
    const { error, status } = await sb().from('comentarios').update({ texto: nuevo }).eq('id', c.id);
    if (error) {
      avisar(explicar(error, status), { tono: 'error' });
      return;
    }
    setLista((l) => l?.map((x) => (x.id === c.id ? { ...x, texto: nuevo, actualizado_en: new Date().toISOString() } : x)) ?? null);
    setEditando(null);
  };

  return (
    <section className="mt-6">
      <h3 className="font-semibold">Comentarios</h3>
      {falla && !lista && (
        <p className="mt-1 text-sm text-tinta-2">
          No se pudieron leer.{' '}
          <button type="button" className="enlace" onClick={() => void leer()}>
            Reintentar
          </button>
        </p>
      )}
      {!!lista?.length && (
        <ul className="mt-2 space-y-4">
          {lista.map((c) => {
            const autor = porId(e.personas, c.autor_id);
            const mio = c.autor_id === yo?.id;
            const editado = Date.parse(c.actualizado_en) - Date.parse(c.creado_en) > 2000;
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar persona={autor} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-semibold">{autor?.nombre ?? 'Alguien'}</span>{' '}
                    <span className="text-tinta-3">
                      {haceCuanto(c.creado_en)}
                      {editado && ', editado'}
                    </span>
                  </p>
                  {editando === c.id ? (
                    <Edicion inicial={c.texto} alGuardar={(v) => guardar(c, v)} alCancelar={() => setEditando(null)} />
                  ) : (
                    <>
                      <p className="break-words whitespace-pre-wrap">{c.texto}</p>
                      {mio && (
                        <p className="mt-0.5 flex gap-4 text-sm">
                          <button type="button" className="enlace" onClick={() => setEditando(c.id)}>
                            Editar
                          </button>
                          <button type="button" className="enlace" onClick={() => void quitar(c)}>
                            Eliminar
                          </button>
                        </p>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="mt-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          void enviar();
        }}
      >
        <textarea
          className="campo field-sizing-content min-h-11 w-full resize-none"
          aria-label="Nuevo comentario"
          placeholder={enCola ? 'Podrás comentar cuando la tarea se envíe' : 'Escribe un comentario'}
          rows={texto ? 3 : 1}
          maxLength={4000}
          disabled={enCola}
          value={texto}
          onChange={(ev) => setTexto(ev.target.value)}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
              ev.preventDefault();
              void enviar();
            } else if (ev.key === 'Escape' && texto) ev.stopPropagation();
          }}
        />
        {texto.trim() && (
          <div className="mt-2 flex items-center gap-3">
            <button type="submit" className="boton boton-rojo" disabled={enviando}>
              {enviando ? 'Enviando…' : 'Comentar'}
            </button>
            <span className="text-sm text-tinta-3 pointer-coarse:hidden">Ctrl + Enter</span>
          </div>
        )}
      </form>
    </section>
  );
}

function Edicion({ inicial, alGuardar, alCancelar }: { inicial: string; alGuardar: (v: string) => Promise<void>; alCancelar: () => void }) {
  const [texto, setTexto] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const limpio = texto.trim();
  return (
    <form
      className="mt-1"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!limpio || limpio === inicial) return alCancelar();
        setGuardando(true);
        void alGuardar(limpio).finally(() => setGuardando(false));
      }}
    >
      <textarea
        autoFocus
        aria-label="Editar comentario"
        className="campo field-sizing-content min-h-20 w-full resize-none"
        maxLength={4000}
        value={texto}
        onChange={(ev) => setTexto(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key !== 'Escape') return;
          ev.stopPropagation();
          alCancelar();
        }}
      />
      <div className="mt-2 flex gap-2">
        <button type="submit" className="boton boton-suave" disabled={!limpio || guardando}>
          Guardar
        </button>
        <button type="button" className="boton boton-texto" onClick={alCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function frase(a: Actividad): string {
  const { valor_anterior: antes, valor_nuevo: ahora } = a;
  const dia = (iso: string) => (/^\d{4}-\d\d-\d\d$/.test(iso) ? fechaCorta(iso) : iso);
  switch (a.campo) {
    case 'creada':
      return 'anotó la tarea';
    case 'titulo':
      return `cambió el título a «${ahora}»`;
    case 'detalle':
      return 'editó el detalle';
    case 'proyecto':
      return ahora ? (antes ? `la movió de ${antes} a ${ahora}` : `la clasificó en ${ahora}`) : `la sacó de ${antes}`;
    case 'responsable':
      return ahora ? `la asignó a ${ahora}` : `quitó a ${antes} como responsable`;
    case 'estado':
      return `la dejó en «${ahora}»`;
    case 'prioridad':
      return `cambió la prioridad a «${ahora}»`;
    case 'tipo':
      return `cambió el tipo a «${ahora}»`;
    case 'contraparte':
      return ahora ? `puso a ${ahora} como contraparte` : `quitó a ${antes} como contraparte`;
    case 'fecha_inicio':
      return ahora ? `fijó el inicio para el ${dia(ahora)}` : 'quitó la fecha de inicio';
    case 'fecha_limite':
      return ahora ? `fijó el vencimiento para el ${dia(ahora)}` : 'quitó el vencimiento';
    case 'eliminada':
      return 'la eliminó';
    case 'restaurada':
      return 'la recuperó';
    default:
      return `cambió ${a.campo}`;
  }
}

function Historial({ tarea, e }: { tarea: Tarea; e: Estado }) {
  const { id, actualizado_en } = tarea;
  const [abierto, setAbierto] = useState(false);
  const [lista, setLista] = useState<Actividad[] | null>(null);
  const [falla, setFalla] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    void sb()
      .from('actividad')
      .select('*')
      .eq('tarea_id', id)
      .order('creado_en', { ascending: false })
      .limit(60)
      .then(({ data, error }) => {
        if (!vigente) return;
        setFalla(!!error);
        if (data) setLista(data as Actividad[]);
      });
    return () => {
      vigente = false;
    };
  }, [abierto, id, actualizado_en]);

  return (
    <details className="mt-6" onToggle={(ev) => setAbierto(ev.currentTarget.open)}>
      <summary className="cursor-pointer rounded-chico font-semibold">Historial</summary>
      {falla && !lista ? (
        <p className="mt-2 text-sm text-tinta-2">No se pudo leer el historial. Ciérralo y vuelve a abrirlo.</p>
      ) : !lista ? (
        <p className="mt-2 text-sm text-tinta-2">Cargando…</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {lista.map((a) => (
            <li key={a.id} className="break-words">
              <span className="font-semibold">{porId(e.personas, a.persona_id)?.nombre ?? 'Alguien'}</span> {frase(a)}{' '}
              <span className="text-tinta-3">{haceCuanto(a.creado_en)}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
