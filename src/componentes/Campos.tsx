'use client';

import { Check, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

/** Colores para categorías, estados y personas. Todos se leen con texto blanco encima. */
export const PALETA: readonly { color: string; nombre: string }[] = [
  { color: '#2f6db5', nombre: 'Azul' },
  { color: '#c2410c', nombre: 'Naranjo' },
  { color: '#8e4ec6', nombre: 'Violeta' },
  { color: '#4d7c0f', nombre: 'Verde hoja' },
  { color: '#a8447f', nombre: 'Magenta' },
  { color: '#5b5bd6', nombre: 'Índigo' },
  { color: '#b45f06', nombre: 'Ámbar' },
  { color: '#00818f', nombre: 'Turquesa' },
  { color: '#7a6a00', nombre: 'Oliva' },
  { color: '#0b7a75', nombre: 'Petróleo' },
  { color: '#6c6c6c', nombre: 'Gris' },
];

/** El primer color de la paleta que nadie usa todavía. */
export function colorLibre(usados: readonly string[]): string {
  const libre = PALETA.find((p) => !usados.includes(p.color));
  return (libre ?? PALETA[usados.length % PALETA.length] ?? PALETA[0]!).color;
}

interface PropsDeControl {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

export function Campo({
  etiqueta,
  ayuda,
  error,
  children,
}: {
  etiqueta: string;
  ayuda?: string;
  error?: string | null;
  children: (props: PropsDeControl) => ReactNode;
}) {
  const id = useId();
  const nota = error || ayuda;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {etiqueta}
      </label>
      {children({
        id,
        'aria-describedby': nota ? `${id}-nota` : undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {nota && (
        <p
          id={`${id}-nota`}
          className={`text-xs text-pretty ${error ? 'font-medium text-rojo-fuerte' : 'text-tinta-3'}`}
        >
          {nota}
        </p>
      )}
    </div>
  );
}

export function Paleta({
  valor,
  alCambiar,
  nombre = 'Color',
}: {
  valor: string;
  alCambiar: (color: string) => void;
  nombre?: string;
}) {
  const grupo = useId();
  const opciones = PALETA.some((p) => p.color === valor)
    ? PALETA
    : [{ color: valor, nombre: 'Color actual' }, ...PALETA];
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">{nombre}</legend>
      <div className="flex flex-wrap gap-1">
        {opciones.map((p) => (
          <label
            key={p.color}
            title={p.nombre}
            className="relative grid size-9 cursor-pointer place-items-center rounded-full hover:bg-fondo has-focus-visible:outline-2 has-focus-visible:outline-tinta pointer-coarse:size-11"
          >
            <input
              type="radio"
              name={grupo}
              value={p.color}
              checked={p.color === valor}
              onChange={() => alCambiar(p.color)}
              aria-label={p.nombre}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            <span
              aria-hidden
              style={{ backgroundColor: p.color }}
              className="grid size-6 place-items-center rounded-full text-white"
            >
              {p.color === valor && <Check className="size-4" strokeWidth={3} />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const MAXIMO_CLAVES = 30;

/** Lista de palabras: se agregan con Enter o coma y se quitan una a una. */
export function Claves({
  etiqueta,
  ayuda,
  valor,
  alCambiar,
}: {
  etiqueta: string;
  ayuda?: string;
  valor: readonly string[];
  alCambiar: (claves: string[]) => void;
}) {
  const [texto, setTexto] = useState('');

  function agregar(crudo: string) {
    const nuevas = crudo
      .split(/[,;\n]/)
      .map((p) => p.trim().replace(/\s+/g, ' ').slice(0, 60))
      .filter(Boolean);
    const juntas = [...valor];
    for (const n of nuevas) {
      const repetida = juntas.some((j) => j.toLocaleLowerCase('es') === n.toLocaleLowerCase('es'));
      if (!repetida && juntas.length < MAXIMO_CLAVES) juntas.push(n);
    }
    if (juntas.length !== valor.length) alCambiar(juntas);
    setTexto('');
  }

  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda}>
      {(props) => (
        <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-chico border border-borde bg-white px-2 py-1.5 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-1 has-[input:focus-visible]:outline-tinta">
          {valor.map((clave) => (
            <span
              key={clave}
              className="inline-flex max-w-full items-center rounded-full bg-linea-2 pl-2.5 text-sm"
            >
              <span className="truncate">{clave}</span>
              <button
                type="button"
                onClick={() => alCambiar(valor.filter((v) => v !== clave))}
                className="grid size-7 shrink-0 place-items-center rounded-full text-tinta-2 hover:text-tinta pointer-coarse:size-9"
              >
                <X aria-hidden className="size-3.5" />
                <span className="sr-only">Quitar «{clave}»</span>
              </button>
            </span>
          ))}
          <input
            {...props}
            value={texto}
            onChange={(ev) => {
              const v = ev.target.value;
              if (/[,;\n]/.test(v)) agregar(v);
              else setTexto(v);
            }}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter' && !ev.nativeEvent.isComposing) {
                ev.preventDefault();
                agregar(texto);
              } else if (ev.key === 'Backspace' && texto === '' && valor.length > 0) {
                alCambiar(valor.slice(0, -1));
              }
            }}
            onBlur={() => texto.trim() && agregar(texto)}
            enterKeyHint="done"
            autoCapitalize="none"
            className="min-w-28 flex-1 bg-transparent px-1 py-0.5 outline-none"
          />
        </div>
      )}
    </Campo>
  );
}
