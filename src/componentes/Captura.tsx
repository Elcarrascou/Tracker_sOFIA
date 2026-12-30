'use client';

import { Building2, Flag, Folder, Plus, SlidersHorizontal, Tag } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { anotar, avisar, eliminarTareas, porId, recortar, useAlmacen, type Estado } from '@/lib/almacen';
import { alinear, proponer, type Ajuste, type Propuesta } from '@/lib/captura';
import { separarLineas } from '@/lib/texto';
import { borrador, dialogoProyecto, useIndice } from '@/lib/ui';
import { Avatar, ChipFecha, ChipLista, opcionesDeProyecto, Punto, vigentes } from './Chips';

const SIN_AJUSTES: Ajuste = {};

function dondeQuedo(e: Estado, propuestas: readonly Propuesta[]): string {
  const proyectos = [...new Set(propuestas.map((p) => p.proyecto_id))];
  const nombre = proyectos.length === 1 ? porId(e.proyectos, proyectos[0])?.nombre : undefined;
  const n = propuestas.length;
  if (n === 1) return nombre ? `Anotada en ${nombre}` : 'Anotada en Por clasificar';
  if (nombre) return `${n} tareas anotadas en ${nombre}`;
  const sueltas = propuestas.filter((p) => !p.proyecto_id).length;
  return sueltas ? `${n} tareas anotadas, ${sueltas} por clasificar` : `${n} tareas anotadas`;
}

/** El lugar donde se escribe. `enHoja`: ocupa la pantalla del celular y confirma ahí mismo. */
export function Captura({ enHoja = false }: { enHoja?: boolean }) {
  const e = useAlmacen();
  const { texto, ajustes } = borrador.usar();
  const indice = useIndice();
  const ruta = usePathname();
  const campo = useRef<HTMLTextAreaElement>(null);
  const [anotado, setAnotado] = useState<{ texto: string; ids: string[] } | null>(null);

  const abierto = /^\/proyectos\/([0-9a-f-]{36})/.exec(ruta)?.[1];
  const proyecto = porId(e.proyectos, abierto)?.activo ? abierto! : null;
  const autor = e.yo?.id ?? null;
  const lineas = useMemo(() => separarLineas(texto), [texto]);
  const propuestas = useMemo(
    () => lineas.map((l, i) => proponer(l, ajustes[i] ?? SIN_AJUSTES, { indice, autor, hoy: e.hoy, proyecto })),
    [lineas, ajustes, indice, autor, e.hoy, proyecto],
  );
  const listo = propuestas.length > 0 && e.fase === 'listo';

  const escribir = (nuevo: string) => {
    if (anotado) setAnotado(null);
    borrador.poner({ texto: nuevo, ajustes: alinear(lineas, separarLineas(nuevo), ajustes) });
  };

  const ajustar = (i: number, cambio: Ajuste) => {
    const actual = borrador.leer();
    const total = separarLineas(actual.texto).length;
    borrador.poner({
      texto: actual.texto,
      ajustes: Array.from({ length: total }, (_, j) => ({ ...actual.ajustes[j], ...(j === i ? cambio : {}) })),
    });
  };

  const enviar = () => {
    if (!listo) return;
    const ids = anotar(propuestas.map(({ motivo: _m, alternativas: _a, ...tarea }) => tarea));
    const mensaje = dondeQuedo(e, propuestas);
    borrador.poner({ texto: '', ajustes: [] });
    if (enHoja) setAnotado({ texto: mensaje, ids });
    else avisar(mensaje, { accion: { texto: 'Deshacer', hacer: () => void eliminarTareas(ids, 'Listo, no quedó anotada.') } });
    campo.current?.focus();
  };

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        enviar();
      }}
    >
      <div className="rounded-medio bg-white has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-white">
        <div className="flex items-end gap-2 p-2">
          <textarea
            ref={campo}
            data-captura={enHoja ? 'hoja' : 'franja'}
            aria-label="¿Qué hay que hacer?"
            placeholder={proyecto ? `Anotar en ${porId(e.proyectos, proyecto)!.nombre}` : '¿Qué hay que hacer?'}
            autoFocus={enHoja}
            enterKeyHint="send"
            autoComplete="off"
            rows={Math.min(8, Math.max(1, texto.split('\n').length))}
            maxLength={20000}
            value={texto}
            onChange={(ev) => escribir(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key !== 'Enter' || ev.shiftKey || ev.nativeEvent.isComposing) return;
              ev.preventDefault();
              enviar();
            }}
            className="field-sizing-content max-h-56 min-h-11 w-full min-w-0 resize-none px-2.5 py-2.5 text-lg outline-none"
          />
          <button type="submit" disabled={!listo} className="boton boton-rojo min-h-11">
            {propuestas.length > 1 ? `Anotar ${propuestas.length}` : 'Anotar'}
          </button>
        </div>
        {propuestas.length > 0 && (
          <ul className="max-h-[45dvh] divide-y divide-linea-2 overflow-y-auto border-t border-linea-2">
            {propuestas.map((p, i) => (
              <Interpretada
                key={i}
                e={e}
                propuesta={p}
                conTitulo={propuestas.length > 1 || p.titulo !== lineas[i]}
                ajustar={(cambio) => ajustar(i, cambio)}
              />
            ))}
          </ul>
        )}
      </div>
      {enHoja && anotado && (
        <p role="status" className="mt-3 flex items-center justify-between gap-3 px-1 font-medium text-white">
          {anotado.texto}
          <button
            type="button"
            className="boton min-h-11 bg-rojo-hondo text-white"
            onClick={() => {
              void eliminarTareas(anotado.ids, 'Listo, no quedó anotada.');
              setAnotado(null);
              campo.current?.focus();
            }}
          >
            Deshacer
          </button>
        </p>
      )}
    </form>
  );
}

interface PropsInterpretada {
  e: Estado;
  propuesta: Propuesta;
  conTitulo: boolean;
  ajustar: (cambio: Ajuste) => void;
}

/** Lo que el portal entendió de una línea; cada parte se corrige con un toque. */
function Interpretada({ e, propuesta: p, conTitulo, ajustar }: PropsInterpretada) {
  const [mas, setMas] = useState(false);
  const proyecto = porId(e.proyectos, p.proyecto_id);
  const responsable = porId(e.personas, p.responsable_id);
  const distinta = (lista: readonly { id: string; es_inicial: boolean }[], id: string | null) =>
    !!id && !porId(lista, id)?.es_inicial;
  const crear = () => dialogoProyecto.poner({ id: null, alGuardar: (id) => ajustar({ proyecto_id: id }) });

  return (
    <li className="px-3 py-2.5">
      {conTitulo && <p className="mb-2 px-1.5 font-semibold text-pretty">{recortar(p.titulo, 160)}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <ChipLista
          nombre="Proyecto"
          valor={p.proyecto_id}
          grupos={opcionesDeProyecto(e, p.proyecto_id)}
          vacio="Por clasificar"
          ninguno="Dejar por clasificar"
          crear="Crear proyecto nuevo…"
          icono={
            proyecto ? (
              <Punto color={porId(e.categorias, proyecto.categoria_id)?.color} />
            ) : (
              <Folder aria-hidden className="size-3.5 shrink-0" />
            )
          }
          nota={p.motivo}
          alElegir={(id) => ajustar({ proyecto_id: id })}
          alCrear={crear}
        />
        {!p.proyecto_id &&
          p.alternativas.slice(0, 2).map((id) => {
            const otro = porId(e.proyectos, id);
            return (
              otro && (
                <button key={id} type="button" className="chip" data-vacio onClick={() => ajustar({ proyecto_id: id })}>
                  <Plus aria-hidden className="size-3.5 shrink-0" />
                  <span className="truncate">{otro.nombre}</span>
                </button>
              )
            );
          })}
        <ChipLista
          nombre="Responsable"
          valor={p.responsable_id}
          grupos={[{ nombre: null, opciones: vigentes(e.personas, p.responsable_id) }]}
          vacio="Sin responsable"
          ninguno="Sin responsable"
          texto={responsable && (responsable.id === e.yo?.id ? 'Para mí' : `Para ${responsable.nombre}`)}
          icono={responsable && <Avatar persona={responsable} />}
          alElegir={(id) => ajustar({ responsable_id: id })}
        />
        <ChipFecha
          nombre="Fecha límite"
          valor={p.fecha_limite}
          vacio="Sin fecha"
          hoy={e.hoy}
          alCambiar={(iso) => ajustar({ fecha_limite: iso })}
        />
        {(mas || p.contraparte_id) && (
          <ChipLista
            nombre="Contraparte"
            valor={p.contraparte_id}
            grupos={gruposContraparte(e, p.contraparte_id)}
            vacio="Contraparte"
            ninguno="Sin contraparte"
            icono={<Building2 aria-hidden className="size-3.5 shrink-0 text-tinta-3" />}
            alElegir={(id) => ajustar({ contraparte_id: id })}
          />
        )}
        {(mas || distinta(e.tipos, p.tipo_id)) && (
          <ChipLista
            nombre="Tipo"
            valor={p.tipo_id ?? e.tipos.find((t) => t.es_inicial)?.id ?? null}
            grupos={[{ nombre: null, opciones: vigentes(e.tipos, p.tipo_id) }]}
            vacio="Tipo"
            icono={<Tag aria-hidden className="size-3.5 shrink-0 text-tinta-3" />}
            alElegir={(id) => id && ajustar({ tipo_id: id })}
          />
        )}
        {(mas || distinta(e.prioridades, p.prioridad_id)) && (
          <ChipLista
            nombre="Prioridad"
            valor={p.prioridad_id ?? e.prioridades.find((x) => x.es_inicial)?.id ?? null}
            grupos={[{ nombre: null, opciones: vigentes(e.prioridades, p.prioridad_id) }]}
            vacio="Prioridad"
            icono={<Flag aria-hidden className="size-3.5 shrink-0 text-tinta-3" />}
            alElegir={(id) => id && ajustar({ prioridad_id: id })}
          />
        )}
        {!mas && (
          <button type="button" className="chip" data-vacio onClick={() => setMas(true)}>
            <SlidersHorizontal aria-hidden className="size-3.5" />
            Más
            <span className="sr-only">: contraparte, tipo y prioridad</span>
          </button>
        )}
      </div>
    </li>
  );
}

export function gruposContraparte(e: Pick<Estado, 'contrapartes'>, elegida: string | null) {
  const lista = vigentes(e.contrapartes, elegida);
  return [
    { nombre: 'Internas', opciones: lista.filter((c) => c.ambito === 'interna') },
    { nombre: 'Externas', opciones: lista.filter((c) => c.ambito === 'externa') },
  ];
}
