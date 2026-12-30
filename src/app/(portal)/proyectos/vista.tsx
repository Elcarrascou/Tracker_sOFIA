'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { Avance } from '@/componentes/Avance';
import { Avatar, Punto } from '@/componentes/Chips';
import { Esqueleto, Vacio } from '@/componentes/Tareas';
import { Titulo } from '@/componentes/Titulo';
import { porId, useAlmacen } from '@/lib/almacen';
import { fechaCorta } from '@/lib/fechas';
import type { Proyecto } from '@/lib/tipos';
import { dialogoProyecto } from '@/lib/ui';
import { avances, proyectosPorCategoria } from '@/lib/vistas';

export function Proyectos() {
  const e = useAlmacen();
  const grupos = useMemo(
    () => proyectosPorCategoria(e.proyectos.filter((p) => p.activo), e.categorias),
    [e.proyectos, e.categorias],
  );
  const archivados = e.proyectos.filter((p) => !p.activo);
  const nuevo = (
    <button type="button" className="boton boton-suave" onClick={() => dialogoProyecto.poner({ id: null })}>
      <Plus aria-hidden className="size-4" /> Nuevo proyecto
    </button>
  );

  return (
    <div className="max-w-5xl">
      <Titulo acciones={e.fase === 'listo' && grupos.length > 0 && nuevo}>Proyectos</Titulo>
      {e.fase === 'cargando' ? (
        <Esqueleto />
      ) : grupos.length === 0 ? (
        <Vacio titulo="Todavía no hay proyectos" accion={nuevo}>
          Un proyecto reúne las tareas chicas de un mismo tema, por ejemplo “Despliegue HBO”. Con sus palabras clave, las
          tareas nuevas llegan solas a él.
        </Vacio>
      ) : (
        grupos.map(({ categoria, proyectos }) => (
          <section key={categoria?.id ?? 'sin'} className="mt-8 first-of-type:mt-0">
            <h2 className="mb-1 flex items-center gap-2 font-semibold">
              <Punto color={categoria?.color} />
              {categoria?.nombre ?? 'Sin categoría'}
            </h2>
            <Lista proyectos={proyectos} />
          </section>
        ))
      )}

      {archivados.length > 0 && (
        <details className="mt-10">
          <summary className="cursor-pointer py-2 font-medium text-tinta-2">Archivados ({archivados.length})</summary>
          <Lista proyectos={archivados} />
        </details>
      )}
    </div>
  );
}

function Lista({ proyectos }: { proyectos: Proyecto[] }) {
  const e = useAlmacen();
  const porProyecto = useMemo(() => avances(e.tareas, e.antiguas, e.hoy), [e.tareas, e.antiguas, e.hoy]);
  return (
    <ul className="divide-y divide-linea-2 border-y border-linea-2">
      {proyectos.map((p) => {
        const a = porProyecto.get(p.id);
        const lider = porId(e.personas, p.lider_id);
        const pendientes = a ? a.total - a.terminadas : 0;
        return (
          <li key={p.id}>
            <Link
              href={`/proyectos/${p.id}`}
              className="-mx-2 grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 rounded-chico px-2 py-3.5 transition-colors duration-150 hover:bg-realce md:grid-cols-[minmax(0,1fr)_9rem_12rem]"
            >
              <span className="min-w-0">
                <span className="block font-medium text-pretty">{p.nombre}</span>
                <span className="mt-0.5 block text-sm text-tinta-2">
                  {pendientes === 0 ? 'Sin pendientes' : pendientes === 1 ? '1 pendiente' : `${pendientes} pendientes`}
                  {a && a.atrasadas > 0 && (
                    <span className="font-semibold text-rojo-fuerte">
                      {' '}
                      · {a.atrasadas === 1 ? '1 atrasada' : `${a.atrasadas} atrasadas`}
                    </span>
                  )}
                  {p.fecha_fin && ` · Termina ${fechaCorta(p.fecha_fin, e.hoy)}`}
                </span>
              </span>
              <span className="flex items-center gap-2 text-sm text-tinta-2 max-md:justify-self-end">
                {lider ? (
                  <>
                    <Avatar persona={lider} />
                    <span className="truncate max-md:sr-only">{lider.nombre}</span>
                  </>
                ) : (
                  <span className="text-tinta-3 max-md:sr-only">Sin líder</span>
                )}
              </span>
              <span className="max-md:col-span-2">
                <Avance avance={a} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
