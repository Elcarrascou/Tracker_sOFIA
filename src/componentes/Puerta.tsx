'use client';

import { useId, useState, type ReactNode } from 'react';

/** Pantalla de acceso: el mismo rojo donde se anota, a página completa. */
export function Puerta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-rojo text-white **:focus-visible:outline-white">
      <div className="mx-auto flex w-full max-w-5xl flex-col justify-center gap-8 px-5 py-10 sm:px-8 md:grid md:grid-cols-[1fr_22rem] md:items-center md:gap-16">
        <div>
          <p className="text-[clamp(2.75rem,9vw,5.5rem)] leading-none font-bold tracking-[-0.03em]">Al día</p>
          <p className="mt-3 max-w-[26ch] text-lg text-balance md:text-xl">
            Las tareas de Productos TV, anotadas en el momento y a la vista de todo el equipo.
          </p>
        </div>
        <div>
          <h1 className="text-xl font-semibold text-balance">{titulo}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}

export function CampoPuerta({
  etiqueta,
  ayuda,
  valor,
  alCambiar,
  tipo,
  autoComplete,
}: {
  etiqueta: string;
  ayuda?: string;
  valor: string;
  alCambiar: (valor: string) => void;
  tipo: 'email' | 'password';
  autoComplete: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const esClave = tipo === 'password';
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className="font-medium">
          {etiqueta}
        </label>
        {esClave && (
          <button
            type="button"
            className="-my-2 rounded-chico px-1 py-2 text-sm underline underline-offset-3"
            aria-pressed={visible}
            aria-controls={id}
            onClick={() => setVisible(!visible)}
          >
            {visible ? 'Ocultar clave' : 'Mostrar clave'}
          </button>
        )}
      </div>
      <input
        id={id}
        className="mt-1.5 min-h-12 w-full rounded-medio bg-white px-3 text-lg text-tinta"
        type={esClave && visible ? 'text' : tipo}
        inputMode={tipo === 'email' ? 'email' : undefined}
        autoCapitalize="none"
        spellCheck={false}
        autoComplete={autoComplete}
        required
        value={valor}
        onChange={(ev) => alCambiar(ev.target.value)}
        aria-describedby={ayuda ? `${id}-ayuda` : undefined}
      />
      {ayuda && (
        <p id={`${id}-ayuda`} className="mt-1.5 text-sm">
          {ayuda}
        </p>
      )}
    </div>
  );
}

export function ErrorPuerta({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-medio bg-white px-3 py-2.5 text-pretty text-rojo-hondo">
      {children}
    </p>
  );
}

export const BOTON_PUERTA = 'boton min-h-12 bg-tinta text-lg text-white hover:bg-black disabled:bg-rojo-hondo';
