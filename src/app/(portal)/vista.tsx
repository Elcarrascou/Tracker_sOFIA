'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { FiltroPersona, useDeQuien } from '@/componentes/FiltroPersona';
import { Esqueleto, ListaTareas, Seccion, Vacio } from '@/componentes/Tareas';
import { Titulo } from '@/componentes/Titulo';
import { useAlmacen } from '@/lib/almacen';
import { fechaLarga } from '@/lib/fechas';
import { mayusculaInicial } from '@/lib/texto';
import { deQuien, hojaAnotar } from '@/lib/ui';
import { agruparPorFecha, porClasificar } from '@/lib/vistas';

export function Hoy() {
  const e = useAlmacen();
  const { valor, filtro } = useDeQuien();
  const grupos = useMemo(
    () => agruparPorFecha(e.tareas, filtro, e.hoy, e.prioridades),
    [e.tareas, filtro, e.hoy, e.prioridades],
  );
  const sueltas = useMemo(() => porClasificar(e.tareas).length, [e.tareas]);

  if (e.fase === 'cargando') {
    return (
      <div className="max-w-4xl">
        <Titulo>Hoy</Titulo>
        <Esqueleto filas={6} />
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <Titulo acciones={<FiltroPersona />}>{mayusculaInicial(fechaLarga(e.hoy))}</Titulo>

      {sueltas > 0 && (
        <p className="mb-6 rounded-medio bg-realce px-3 py-2 text-sm">
          {sueltas === 1 ? 'Hay 1 tarea sin proyecto.' : `Hay ${sueltas} tareas sin proyecto.`}{' '}
          <Link href="/por-clasificar" className="enlace">
            Clasificar
          </Link>
        </p>
      )}

      {grupos.map((g) => (
        <Seccion key={g.clave} titulo={g.titulo} cuenta={g.tareas.length} tono={g.clave === 'atrasadas' ? 'rojo' : undefined}>
          <ListaTareas tareas={g.tareas} mostrarPersona={valor === 'todos'} />
        </Seccion>
      ))}

      {grupos.length === 0 &&
        (e.tareas.size === 0 ? (
          <Vacio
            titulo="Nada anotado todavía"
            accion={
              <button type="button" className="boton boton-rojo md:hidden" onClick={() => hojaAnotar.poner(true)}>
                Anotar la primera
              </button>
            }
          >
            Anota lo que salga de la próxima reunión, una tarea por línea y en cualquier orden. El proyecto, la fecha y
            la persona se reconocen solos, y siempre los puedes corregir.
          </Vacio>
        ) : (
          <Vacio
            titulo={valor === 'yo' ? 'No tienes pendientes' : 'No hay pendientes'}
            accion={
              valor !== 'todos' && (
                <button type="button" className="boton boton-suave" onClick={() => deQuien.poner('todos')}>
                  Ver las del equipo
                </button>
              )
            }
          >
            {valor === 'yo' ? 'Lo que te asignen o anotes sin responsable aparece aquí.' : 'Lo que se anote aparece aquí al instante.'}
          </Vacio>
        ))}
    </div>
  );
}
