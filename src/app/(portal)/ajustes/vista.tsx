'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { MAESTRAS, type TablaMaestra } from '@/componentes/Mantenedor';
import { Titulo } from '@/componentes/Titulo';
import { useAlmacen } from '@/lib/almacen';

const GRUPOS: { titulo: string; tablas: ('proyectos' | TablaMaestra)[] }[] = [
  { titulo: 'Para agrupar', tablas: ['proyectos', 'categorias', 'contrapartes'] },
  { titulo: 'Para seguir cada tarea', tablas: ['estados', 'prioridades', 'tipos'] },
  { titulo: 'Personas', tablas: ['personas'] },
];

const PROYECTOS = {
  titulo: 'Proyectos',
  bajada: 'Los temas grandes donde caen las tareas pequeñas.',
};

export function Ajustes() {
  const e = useAlmacen();
  return (
    <>
      <Titulo bajada="Las listas con que se ordena el trabajo. Lo que cambies aquí lo ve todo el equipo.">Ajustes</Titulo>
      <div className="mt-6 flex flex-col gap-8">
        {GRUPOS.map((g) => (
          <section key={g.titulo}>
            <h2 className="font-semibold">{g.titulo}</h2>
            <ul className="mt-2 divide-y divide-linea border-y border-linea">
              {g.tablas.map((tabla) => {
                const def = tabla === 'proyectos' ? PROYECTOS : MAESTRAS[tabla];
                const vigentes = e[tabla].filter((x) => x.activo).length;
                return (
                  <li key={tabla}>
                    <Link
                      href={tabla === 'proyectos' ? '/proyectos' : `/ajustes/${tabla}`}
                      className="-mx-2 flex min-h-16 items-center gap-4 rounded-chico px-2 py-3 hover:bg-realce"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{def.titulo}</span>
                        <span className="mt-0.5 block text-sm text-pretty text-tinta-2">{def.bajada}</span>
                      </span>
                      <span className="text-sm text-tinta-2 tabular-nums">{vigentes}</span>
                      <ChevronRight size={18} className="flex-none text-tinta-3" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
