'use client';

import { useMemo } from 'react';
import { porId, useAlmacen } from '@/lib/almacen';
import { deQuien } from '@/lib/ui';
import { esDe } from '@/lib/vistas';
import { Avatar, ChipLista, vigentes } from './Chips';
import { Segmento } from './Segmento';

/** De quién son las tareas que se están mirando. La elección se recuerda en este equipo. */
export function useDeQuien() {
  const { personas, yo } = useAlmacen();
  const guardado = deQuien.usar();
  const valor = guardado === 'yo' || guardado === 'todos' || porId(personas, guardado) ? guardado : 'todos';
  const filtro = useMemo(() => esDe(valor, yo?.id), [valor, yo?.id]);
  return { valor, filtro };
}

export function FiltroPersona() {
  const { personas } = useAlmacen();
  const { valor } = useDeQuien();
  const persona = porId(personas, valor);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmento
        etiqueta="De quién"
        valor={valor === 'yo' ? 'yo' : 'todos'}
        opciones={[
          { id: 'yo', nombre: 'Mías' },
          { id: 'todos', nombre: 'Equipo' },
        ]}
        alCambiar={(v) => deQuien.poner(v)}
      />
      {valor !== 'yo' && (
        <ChipLista
          nombre="Responsable"
          valor={persona?.id ?? null}
          grupos={[{ nombre: null, opciones: vigentes(personas, persona?.id ?? null) }]}
          vacio="Todas las personas"
          ninguno="Todas las personas"
          icono={persona && <Avatar persona={persona} />}
          alElegir={(id) => deQuien.poner(id ?? 'todos')}
        />
      )}
    </div>
  );
}
