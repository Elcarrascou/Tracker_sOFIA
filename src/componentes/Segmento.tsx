'use client';

import { useId } from 'react';

/** Elección entre pocas vistas. Son radios de verdad: flechas y lector de pantalla funcionan solos. */
export function Segmento<T extends string>({
  etiqueta,
  valor,
  opciones,
  alCambiar,
}: {
  etiqueta: string;
  valor: T;
  opciones: readonly { id: T; nombre: string }[];
  alCambiar: (id: T) => void;
}) {
  const grupo = useId();
  return (
    <fieldset className="inline-flex rounded-medio bg-realce p-0.5">
      <legend className="sr-only">{etiqueta}</legend>
      {opciones.map((o) => (
        <label
          key={o.id}
          className="flex min-h-8 cursor-pointer items-center rounded-chico px-3 text-sm font-medium text-tinta-2 transition-colors duration-150 hover:text-tinta has-checked:bg-white has-checked:font-semibold has-checked:text-tinta has-checked:shadow-[0_0_2px_rgb(0_0_0/.25)] has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-tinta pointer-coarse:min-h-10"
        >
          <input
            type="radio"
            name={grupo}
            value={o.id}
            checked={o.id === valor}
            onChange={() => alCambiar(o.id)}
            className="sr-only"
          />
          {o.nombre}
        </label>
      ))}
    </fieldset>
  );
}
