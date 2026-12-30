'use client';

import { useMemo, useState } from 'react';
import { ChipLista, opcionesDeProyecto, vigentes } from '@/componentes/Chips';
import { FiltroPersona, useDeQuien } from '@/componentes/FiltroPersona';
import { Gantt, type GrupoGantt } from '@/componentes/Gantt';
import { Esqueleto } from '@/componentes/Tareas';
import { Titulo } from '@/componentes/Titulo';
import { porId, useAlmacen } from '@/lib/almacen';
import type { Tarea } from '@/lib/tipos';
import { rango } from '@/lib/vistas';

const GRIS = '#6c6c6c';

export function Cronograma() {
  const e = useAlmacen();
  const { filtro } = useDeQuien();
  const [donde, setDonde] = useState<string | null>(null);
  const [terminadas, setTerminadas] = useState(false);

  const grupos = useMemo(() => {
    const porProyecto = new Map<string | null, Tarea[]>();
    for (const t of e.tareas.values()) {
      if (!filtro(t) || (!terminadas && t.completada_en)) continue;
      const lista = porProyecto.get(t.proyecto_id);
      if (lista) lista.push(t);
      else porProyecto.set(t.proyecto_id, [t]);
    }
    const orden = new Map(e.categorias.map((c, i) => [c.id, i]));
    const peso = (id: string | null) => (id ? (orden.get(id) ?? 999) : 1000);
    const salida: GrupoGantt[] = e.proyectos
      .filter((p) => !donde || p.id === donde || p.categoria_id === donde)
      .toSorted((a, b) => peso(a.categoria_id) - peso(b.categoria_id))
      .flatMap((p) => {
        const tareas = porProyecto.get(p.id);
        if (!tareas) return [];
        const { fecha_inicio, fecha_fin } = p;
        const color = porId(e.categorias, p.categoria_id)?.color ?? GRIS;
        return [{ id: p.id, nombre: p.nombre, color, href: `/proyectos/${p.id}`, fecha_inicio, fecha_fin, tareas }];
      });
    const sueltas = porProyecto.get(null);
    if (sueltas && !donde) {
      salida.push({ id: 'sueltas', nombre: 'Por clasificar', color: GRIS, href: '/por-clasificar', tareas: sueltas });
    }
    return salida;
  }, [e.tareas, e.proyectos, e.categorias, filtro, terminadas, donde]);

  const leyenda = useMemo(() => {
    const visibles = new Set(grupos.filter((g) => g.tareas.some(rango)).map((g) => porId(e.proyectos, g.id)?.categoria_id ?? null));
    return [
      ...e.categorias.filter((c) => visibles.has(c.id)),
      ...(visibles.has(null) ? [{ nombre: 'Sin categoría', color: GRIS }] : []),
    ];
  }, [grupos, e.categorias, e.proyectos]);

  return (
    <div>
      <Titulo>Cronograma</Titulo>
      {e.fase === 'cargando' ? (
        <Esqueleto />
      ) : (
        <Gantt
          grupos={grupos}
          leyenda={leyenda}
          filtros={
            <>
              <FiltroPersona />
              <ChipLista
                nombre="Proyecto o categoría"
                valor={donde}
                grupos={[
                  { nombre: 'Categorías completas', opciones: vigentes(e.categorias, donde) },
                  ...opcionesDeProyecto(e, donde),
                ]}
                vacio="Todos los proyectos"
                ninguno="Todos los proyectos"
                alElegir={setDonde}
              />
              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-tinta-2">
                <input
                  type="checkbox"
                  className="size-4 accent-tinta"
                  checked={terminadas}
                  onChange={(ev) => setTerminadas(ev.target.checked)}
                />
                Ver terminadas
              </label>
            </>
          }
        />
      )}
    </div>
  );
}
