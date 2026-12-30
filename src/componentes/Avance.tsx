import type { Avance as DatosAvance } from '@/lib/vistas';

/** Cuántas tareas del proyecto están listas. El número va siempre escrito, la barra solo acompaña. */
export function Avance({ avance }: { avance: DatosAvance | undefined }) {
  if (!avance?.total) return <span className="text-sm text-tinta-3">Sin tareas</span>;
  return (
    <span className="flex items-center gap-3 text-sm text-tinta-2">
      <span aria-hidden className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-linea">
        <span className="block h-full rounded-full bg-verde" style={{ width: `${avance.porcentaje}%` }} />
      </span>
      <span className="shrink-0 tabular-nums">
        {avance.terminadas} de {avance.total}
        <span className="sr-only"> listas</span>
      </span>
    </span>
  );
}
