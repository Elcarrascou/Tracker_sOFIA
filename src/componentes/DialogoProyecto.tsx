'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { avisar, eliminarMaestra, guardarMaestra, porId, useAlmacen } from '@/lib/almacen';
import { sugerirClaves } from '@/lib/clasificador';
import { dialogoProyecto, type PedidoProyecto } from '@/lib/ui';
import { Campo, Claves, colorLibre } from './Campos';
import { CREAR, Opciones, useCampoFecha, vigentes } from './Chips';

export function DialogoProyecto() {
  const pedido = dialogoProyecto.usar();
  if (!pedido) return null;
  return <Formulario key={pedido.id ?? 'nuevo'} pedido={pedido} />;
}

function Formulario({ pedido }: { pedido: PedidoProyecto }) {
  const e = useAlmacen();
  const actual = porId(e.proyectos, pedido.id);
  const caja = useRef<HTMLDialogElement>(null);
  const primero = useRef<HTMLInputElement>(null);

  const [nombre, setNombre] = useState(actual?.nombre ?? pedido.nombre ?? '');
  const [descripcion, setDescripcion] = useState(actual?.descripcion ?? '');
  const [categoria, setCategoria] = useState<string | null>(actual?.categoria_id ?? null);
  const [categoriaNueva, setCategoriaNueva] = useState('');
  const [lider, setLider] = useState<string | null>(actual?.lider_id ?? null);
  const [inicio, setInicio] = useState<string | null>(actual?.fecha_inicio ?? null);
  const [fin, setFin] = useState<string | null>(actual?.fecha_fin ?? null);
  const [claves, setClaves] = useState<string[] | null>(actual ? actual.palabras_clave : null);
  const [error, setError] = useState<{ campo: 'nombre' | 'categoria' | 'fechas' | 'general'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const campoInicio = useCampoFecha(inicio, setInicio);
  const campoFin = useCampoFecha(fin, setFin);

  useEffect(() => {
    const d = caja.current;
    if (d && !d.open) d.showModal();
    // showModal enfoca el primer control, que es «Cerrar»: un espacio al escribir cerraba el diálogo.
    primero.current?.focus();
  }, []);

  const cerrar = () => caja.current?.close();
  const usadas = actual ? [...e.tareas.values()].filter((t) => t.proyecto_id === actual.id).length + (e.antiguas.get(actual.id) ?? 0) : 0;
  const palabras = claves ?? sugerirClaves(nombre);

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    if (ocupado) return;
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    if (!limpio) return setError({ campo: 'nombre', texto: 'Ponle un nombre al proyecto.' });
    if (inicio && fin && inicio > fin) return setError({ campo: 'fechas', texto: 'El término queda antes del inicio.' });
    if (categoria === CREAR && !categoriaNueva.trim()) return setError({ campo: 'categoria', texto: 'Escribe el nombre de la categoría.' });

    setError(null);
    setOcupado(true);
    let categoriaId = categoria;
    if (categoria === CREAR) {
      const r = await guardarMaestra('categorias', null, {
        nombre: categoriaNueva.trim().replace(/\s+/g, ' '),
        color: colorLibre(e.categorias.map((c) => c.color)),
        orden: Math.max(0, ...e.categorias.map((c) => c.orden)) + 1,
      });
      if (!r.ok) {
        setOcupado(false);
        return setError({ campo: 'categoria', texto: r.error });
      }
      categoriaId = r.id;
      setCategoria(r.id);
      setCategoriaNueva('');
    }

    const r = await guardarMaestra('proyectos', actual?.id ?? null, {
      nombre: limpio,
      descripcion: descripcion.trim(),
      categoria_id: categoriaId,
      lider_id: lider,
      fecha_inicio: inicio,
      fecha_fin: fin,
      palabras_clave: palabras,
      ...(!actual && { orden: Math.max(0, ...e.proyectos.map((p) => p.orden)) + 1 }),
    });
    setOcupado(false);
    if (!r.ok) return setError({ campo: 'general', texto: r.error });
    pedido.alGuardar?.(r.id);
    if (!pedido.alGuardar) avisar(actual ? 'Proyecto guardado' : `Proyecto «${limpio}» creado`);
    cerrar();
  }

  async function archivar(activo: boolean) {
    if (!actual) return;
    setOcupado(true);
    const r = await guardarMaestra('proyectos', actual.id, { activo });
    setOcupado(false);
    if (!r.ok) return setError({ campo: 'general', texto: r.error });
    avisar(activo ? 'Proyecto activo otra vez' : 'Proyecto archivado. Sus tareas siguen guardadas.');
    cerrar();
  }

  async function eliminar() {
    if (!actual) return;
    setOcupado(true);
    const r = await eliminarMaestra('proyectos', actual.id);
    setOcupado(false);
    setConfirmar(false);
    if (!r.ok) return setError({ campo: 'general', texto: r.error });
    avisar('Proyecto eliminado');
    cerrar();
  }

  const errorDe = (campo: string) => (error?.campo === campo ? error.texto : null);

  return (
    <dialog
      ref={caja}
      onClose={() => dialogoProyecto.poner(null)}
      aria-labelledby="titulo-proyecto"
      className="max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-grande bg-white shadow-panel"
    >
      <form onSubmit={guardar} noValidate className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <h2 id="titulo-proyecto" className="text-xl font-semibold">
            {actual ? 'Editar proyecto' : 'Nuevo proyecto'}
          </h2>
          <button type="button" className="icono -mr-2" onClick={cerrar}>
            <X aria-hidden className="size-5" />
            <span className="sr-only">Cerrar sin guardar</span>
          </button>
        </header>

        <div className="grid min-h-0 gap-4 overflow-y-auto px-5 pt-2 pb-5">
          <Campo etiqueta="Nombre" error={errorDe('nombre')}>
            {(p) => (
              <input
                {...p}
                ref={primero}
                className="campo"
                value={nombre}
                maxLength={120}
                autoComplete="off"
                placeholder="Ej.: Despliegue HBO"
                onChange={(ev) => setNombre(ev.target.value)}
              />
            )}
          </Campo>

          <Claves
            etiqueta="Palabras que lo identifican"
            ayuda="Cuando una tarea las mencione, el portal propone este proyecto. Sepáralas con coma."
            valor={palabras}
            alCambiar={setClaves}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Categoría" error={categoria === CREAR ? null : errorDe('categoria')}>
              {(p) => (
                <select {...p} className="campo" value={categoria ?? ''} onChange={(ev) => setCategoria(ev.target.value || null)}>
                  <option value="">Sin categoría</option>
                  <Opciones
                    grupos={[{ nombre: null, opciones: vigentes(e.categorias, categoria) }]}
                    crear="Nueva categoría…"
                  />
                </select>
              )}
            </Campo>
            <Campo etiqueta="Lidera">
              {(p) => (
                <select {...p} className="campo" value={lider ?? ''} onChange={(ev) => setLider(ev.target.value || null)}>
                  <option value="">Sin líder</option>
                  <Opciones grupos={[{ nombre: null, opciones: vigentes(e.personas, lider) }]} />
                </select>
              )}
            </Campo>
          </div>

          {categoria === CREAR && (
            <Campo etiqueta="Nombre de la categoría nueva" error={errorDe('categoria')}>
              {(p) => (
                <input
                  {...p}
                  autoFocus
                  className="campo"
                  value={categoriaNueva}
                  maxLength={60}
                  autoComplete="off"
                  onChange={(ev) => setCategoriaNueva(ev.target.value)}
                />
              )}
            </Campo>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Inicio">{(p) => <input {...p} {...campoInicio} type="date" className="campo" />}</Campo>
            <Campo etiqueta="Término" error={errorDe('fechas')}>
              {(p) => <input {...p} {...campoFin} type="date" className="campo" />}
            </Campo>
          </div>

          <Campo etiqueta="Descripción">
            {(p) => (
              <textarea
                {...p}
                className="campo min-h-20 field-sizing-content py-2"
                value={descripcion}
                maxLength={4000}
                onChange={(ev) => setDescripcion(ev.target.value)}
              />
            )}
          </Campo>

          {actual && (
            <div className="flex flex-wrap items-center gap-2 border-t border-linea-2 pt-4">
              {confirmar ? (
                <>
                  <p className="mr-auto text-sm">Se elimina para siempre. ¿Seguro?</p>
                  <button type="button" className="boton boton-texto" onClick={() => setConfirmar(false)}>
                    No
                  </button>
                  <button type="button" className="boton boton-suave text-rojo-fuerte" disabled={ocupado} onClick={() => void eliminar()}>
                    Sí, eliminar
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="boton boton-suave" disabled={ocupado} onClick={() => void archivar(!actual.activo)}>
                    {actual.activo ? 'Archivar' : 'Activar'}
                  </button>
                  {usadas === 0 ? (
                    <button type="button" className="boton boton-texto" disabled={ocupado} onClick={() => setConfirmar(true)}>
                      Eliminar
                    </button>
                  ) : (
                    <p className="text-sm text-pretty text-tinta-3">
                      Tiene {usadas} {usadas === 1 ? 'tarea' : 'tareas'}. Al archivarlo sale de las listas y nada se borra.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-linea px-5 py-3">
          {error?.campo === 'general' && (
            <p role="alert" className="mr-auto text-sm font-medium text-rojo-fuerte">
              {error.texto}
            </p>
          )}
          <button type="button" className="boton boton-texto" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="boton boton-rojo" disabled={ocupado}>
            {ocupado ? 'Guardando…' : actual ? 'Guardar' : 'Crear proyecto'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
