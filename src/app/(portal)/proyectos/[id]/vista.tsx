'use client';

import { ArrowLeft, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Antiguas } from '@/componentes/Antiguas';
import { Avance } from '@/componentes/Avance';
import { Avatar, Punto } from '@/componentes/Chips';
import { Gantt } from '@/componentes/Gantt';
import { Segmento } from '@/componentes/Segmento';
import { Esqueleto, ListaTareas, Vacio } from '@/componentes/Tareas';
import { Titulo } from '@/componentes/Titulo';
import { porId, useAlmacen } from '@/lib/almacen';
import { fechaCorta } from '@/lib/fechas';
import { dialogoProyecto } from '@/lib/ui';
import { avances, comparar } from '@/lib/vistas';

export function ProyectoVista() {
  const { id } = useParams<{ id: string }>();
  const e = useAlmacen();
  const [modo, setModo] = useState<'lista' | 'cronograma'>('lista');
  const p = porId(e.proyectos, id);
  const categoria = porId(e.categorias, p?.categoria_id);

  const { todas, abiertas, terminadas } = useMemo(() => {
    const todas = [...e.tareas.values()].filter((t) => t.proyecto_id === id);
    return {
      todas,
      abiertas: todas
        .filter((t) => !t.completada_en && (!t.padre_id || e.tareas.get(t.padre_id)?.completada_en !== null))
        .sort(comparar(e.prioridades)),
      terminadas: todas
        .filter((t) => t.completada_en && (!t.padre_id || !e.tareas.has(t.padre_id)))
        .sort((a, b) => (b.completada_en ?? '').localeCompare(a.completada_en ?? '')),
    };
  }, [e.tareas, e.prioridades, id]);
  const avance = useMemo(() => avances(e.tareas, e.antiguas, e.hoy).get(id), [e.tareas, e.antiguas, e.hoy, id]);

  const grupos = useMemo(
    () =>
      p
        ? [
            {
              id: p.id,
              nombre: p.nombre,
              color: categoria?.color ?? '#6c6c6c',
              fecha_inicio: p.fecha_inicio,
              fecha_fin: p.fecha_fin,
              tareas: todas,
            },
          ]
        : [],
    [p, categoria, todas],
  );

  const volver = (
    <Link href="/proyectos" className="mb-3 inline-flex min-h-8 items-center gap-1.5 text-sm text-tinta-2 hover:text-tinta">
      <ArrowLeft aria-hidden className="size-4" /> Proyectos
    </Link>
  );

  if (!p) {
    return (
      <div className="max-w-4xl">
        {volver}
        {e.fase === 'cargando' ? (
          <Esqueleto />
        ) : (
          <Vacio titulo="Este proyecto ya no existe">Puede que lo hayan eliminado o que el enlace esté incompleto.</Vacio>
        )}
      </div>
    );
  }

  const lider = porId(e.personas, p.lider_id);
  const plazo = [p.fecha_inicio && `desde ${fechaCorta(p.fecha_inicio, e.hoy)}`, p.fecha_fin && `hasta ${fechaCorta(p.fecha_fin, e.hoy)}`]
    .filter(Boolean)
    .join(' ');
  const antiguas = e.antiguas.get(id) ?? 0;

  return (
    <div className={modo === 'lista' ? 'max-w-4xl' : ''}>
      {volver}
      <Titulo
        bajada={p.descripcion ? <span className="whitespace-pre-line">{p.descripcion}</span> : undefined}
        acciones={
          <button type="button" className="boton boton-suave" onClick={() => dialogoProyecto.poner({ id: p.id })}>
            <Pencil aria-hidden className="size-4" /> Editar
          </button>
        }
      >
        {p.nombre}
      </Titulo>

      <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-tinta-2">
        {!p.activo && <span className="font-semibold text-tinta">Archivado</span>}
        {categoria && (
          <span className="flex items-center gap-2">
            <Punto color={categoria.color} />
            {categoria.nombre}
          </span>
        )}
        <span className="flex items-center gap-2">
          {lider ? (
            <>
              <Avatar persona={lider} /> {lider.nombre} lo lleva
            </>
          ) : (
            'Nadie lo lleva todavía'
          )}
        </span>
        {plazo && <span className="first-letter:uppercase">{plazo}</span>}
        <span className="w-44">
          <Avance avance={avance} />
        </span>
      </div>

      <Segmento
        etiqueta="Cómo ver las tareas"
        valor={modo}
        opciones={[
          { id: 'lista', nombre: 'Lista' },
          { id: 'cronograma', nombre: 'Cronograma' },
        ]}
        alCambiar={setModo}
      />

      <div className="mt-4">
        {modo === 'cronograma' ? (
          <Gantt grupos={grupos} />
        ) : (
          <>
            {abiertas.length > 0 ? (
              <ListaTareas tareas={abiertas} mostrarProyecto={false} anidar />
            ) : (
              <Vacio titulo={terminadas.length || antiguas ? 'No queda nada pendiente' : 'Este proyecto no tiene tareas'}>
                Lo que anotes mirando esta página queda en este proyecto.
              </Vacio>
            )}
            {terminadas.length > 0 && (
              <details className="mt-8">
                <summary className="cursor-pointer py-2 font-medium text-tinta-2">Terminadas ({terminadas.length})</summary>
                <ListaTareas tareas={terminadas} mostrarProyecto={false} anidar />
              </details>
            )}
            {antiguas > 0 && <Antiguas proyectoId={id} total={antiguas} />}
          </>
        )}
      </div>
    </div>
  );
}
