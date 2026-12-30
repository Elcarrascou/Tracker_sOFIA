'use client';

import { Calendar, ChevronDown, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { fechaRelativa } from '@/lib/fechas';
import type { Categoria, Maestras, Persona, Proyecto } from '@/lib/tipos';
import { proyectosPorCategoria } from '@/lib/vistas';

export interface GrupoOpciones {
  nombre: string | null;
  opciones: readonly { id: string; nombre: string }[];
}

export const CREAR = '__crear';

export function Punto({ color, className = '' }: { color?: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-2 shrink-0 rounded-full ${className}`}
      style={{ backgroundColor: color ?? 'var(--color-borde)' }}
    />
  );
}

export function iniciales(nombre: string): string {
  const [a = '', b = ''] = nombre.trim().split(/\s+/);
  return (b ? a.slice(0, 1) + b.slice(0, 1) : a.slice(0, 2)).toLocaleUpperCase('es-CL');
}

export function Avatar({ persona, grande = false }: { persona: Persona | undefined; grande?: boolean }) {
  const tamano = grande ? 'size-8 text-xs' : 'size-6 text-[0.625rem]';
  if (!persona) {
    return (
      <span
        title="Sin responsable"
        className={`inline-block shrink-0 rounded-full border border-dashed border-borde ${tamano}`}
      >
        <span className="sr-only">Sin responsable</span>
      </span>
    );
  }
  return (
    <span
      title={persona.nombre}
      className={`inline-grid shrink-0 place-items-center rounded-full font-bold text-white ${tamano}`}
      style={{ backgroundColor: persona.color }}
    >
      <span aria-hidden>{iniciales(persona.nombre)}</span>
      <span className="sr-only">{persona.nombre}</span>
    </span>
  );
}

/** Las opciones activas, más la elegida aunque esté archivada: si no, el control mentiría. */
export function vigentes<T extends { id: string; activo: boolean }>(lista: readonly T[], elegida: string | null): T[] {
  return lista.filter((x) => x.activo || x.id === elegida);
}

export function opcionesDeProyecto(m: Pick<Maestras, 'proyectos' | 'categorias'>, elegido: string | null): GrupoOpciones[] {
  return proyectosPorCategoria<Categoria>(vigentes<Proyecto>(m.proyectos, elegido), m.categorias).map((g) => ({
    nombre: g.categoria?.nombre ?? 'Sin categoría',
    opciones: g.proyectos,
  }));
}

export function Opciones({ grupos, crear }: { grupos: readonly GrupoOpciones[]; crear?: string }) {
  return (
    <>
      {grupos.map((g, i) => {
        const opciones = g.opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nombre}
          </option>
        ));
        return g.nombre && opciones.length ? (
          <optgroup key={g.nombre} label={g.nombre}>
            {opciones}
          </optgroup>
        ) : (
          <optgroup key={i} label="">
            {opciones}
          </optgroup>
        );
      })}
      {crear && <option value={CREAR}>＋ {crear}</option>}
    </>
  );
}

interface PropsChipLista {
  nombre: string;
  valor: string | null;
  grupos: readonly GrupoOpciones[];
  /** Texto del chip cuando no hay nada elegido. */
  vacio: string;
  /** Texto de la opción que quita la elección; sin él no se puede quitar. */
  ninguno?: string;
  crear?: string;
  icono?: ReactNode;
  /** Reemplaza el nombre de la opción elegida dentro del chip. */
  texto?: string;
  nota?: string | null;
  alElegir: (id: string | null) => void;
  alCrear?: () => void;
}

export function ChipLista({ nombre, valor, grupos, vacio, ninguno, crear, icono, texto, nota, alElegir, alCrear }: PropsChipLista) {
  const elegida = valor && grupos.flatMap((g) => g.opciones).find((o) => o.id === valor);
  return (
    <span className="chip" data-vacio={!elegida}>
      {icono}
      <span className="truncate">
        {elegida ? (texto ?? elegida.nombre) : vacio}
        {elegida && nota && <span className="font-normal text-tinta-3"> {nota}</span>}
      </span>
      <ChevronDown aria-hidden className="size-3.5 shrink-0 text-tinta-3" />
      <select
        aria-label={nombre}
        value={elegida ? valor : ''}
        onChange={(ev) => {
          const v = ev.target.value;
          if (v === CREAR) alCrear?.();
          else alElegir(v || null);
        }}
      >
        {(ninguno || !elegida) && <option value="">{ninguno ?? vacio}</option>}
        <Opciones grupos={grupos} crear={crear} />
      </select>
    </span>
  );
}

/** Sincroniza un campo de fecha sin pisar lo que la persona va escribiendo segmento a segmento. */
export function useCampoFecha(valor: string | null, alCambiar: (iso: string | null) => void) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.value !== (valor ?? '')) ref.current.value = valor ?? '';
  }, [valor]);
  return {
    ref,
    defaultValue: valor ?? '',
    min: '2000-01-01',
    max: '2100-12-31',
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) => {
      const v = ev.target.value;
      // Al escribir el año a mano pasan valores como 0002; se esperan los cuatro dígitos.
      if (v && !/^20\d\d-/.test(v)) return;
      if ((v || null) !== valor) alCambiar(v || null);
    },
  };
}

interface PropsChipFecha {
  nombre: string;
  valor: string | null;
  vacio: string;
  hoy: string;
  alCambiar: (iso: string | null) => void;
}

export function ChipFecha({ nombre, valor, vacio, hoy, alCambiar }: PropsChipFecha) {
  const campo = useCampoFecha(valor, alCambiar);
  return (
    <span className="inline-flex max-w-full items-center">
      <span className="chip" data-vacio={!valor}>
        <Calendar aria-hidden className="size-3.5 shrink-0 text-tinta-3" />
        <span className="truncate">{valor ? fechaRelativa(valor, hoy) : vacio}</span>
        <input
          type="date"
          aria-label={nombre}
          {...campo}
          onClick={(ev) => {
            try {
              ev.currentTarget.showPicker();
            } catch {
              // El navegador abre el calendario por su cuenta.
            }
          }}
        />
      </span>
      {valor && (
        <button type="button" className="icono size-8!" onClick={() => alCambiar(null)}>
          <X aria-hidden className="size-3.5" />
          <span className="sr-only">Quitar {nombre.toLocaleLowerCase('es-CL')}</span>
        </button>
      )}
    </span>
  );
}
