'use client';

import { FolderPlus } from 'lucide-react';
import { useMemo } from 'react';
import { ChipLista, Punto, opcionesDeProyecto } from '@/componentes/Chips';
import { Esqueleto, Vacio } from '@/componentes/Tareas';
import { Titulo } from '@/componentes/Titulo';
import { avisar, cambiarTarea, leerEstado, porId, useAlmacen } from '@/lib/almacen';
import { entender } from '@/lib/clasificador';
import { haceCuanto } from '@/lib/fechas';
import type { Tarea } from '@/lib/tipos';
import { abrirTarea, dialogoProyecto, useIndice } from '@/lib/ui';
import { porClasificar } from '@/lib/vistas';

export function PorClasificar() {
  const e = useAlmacen();
  const indice = useIndice();
  const filas = useMemo(
    () =>
      porClasificar(e.tareas).map((tarea) => {
        const lectura = entender(tarea.titulo, indice, { autor: tarea.creada_por, hoy: e.hoy });
        const otras = lectura.alternativas.filter((id) => id !== lectura.proyecto?.id).slice(0, 3);
        return { tarea, propuesta: lectura.proyecto, otras };
      }),
    [e.tareas, e.hoy, indice],
  );
  const conPropuesta = filas.filter((f) => f.propuesta);

  const clasificar = async (pares: { tarea: Tarea; proyecto: string }[]) => {
    const hechas = await Promise.all(
      pares.map(async (p) => ((await cambiarTarea(p.tarea.id, { proyecto_id: p.proyecto, clasificacion_auto: false })) ? p : null)),
    );
    const buenas = hechas.filter((p) => p !== null);
    const primera = buenas[0];
    if (!primera) return;
    avisar(
      buenas.length === 1
        ? `Quedó en ${porId(leerEstado().proyectos, primera.proyecto)?.nombre ?? 'el proyecto'}`
        : `${buenas.length} tareas clasificadas`,
      {
        accion: {
          texto: 'Deshacer',
          hacer: () => {
            for (const p of buenas) void cambiarTarea(p.tarea.id, { proyecto_id: null });
          },
        },
      },
    );
  };

  const color = (id: string) => porId(e.categorias, porId(e.proyectos, id)?.categoria_id)?.color;

  return (
    <div className="max-w-4xl">
      <Titulo
        bajada={filas.length > 0 ? 'Elige a qué proyecto va cada una. Lo que elijas ayuda a reconocer las próximas.' : undefined}
        acciones={
          conPropuesta.length > 1 && (
            <button
              type="button"
              className="boton boton-suave"
              onClick={() =>
                void clasificar(
                  conPropuesta.flatMap((f) => (f.propuesta ? [{ tarea: f.tarea, proyecto: f.propuesta.id }] : [])),
                )
              }
            >
              Aceptar las {conPropuesta.length} sugerencias
            </button>
          )
        }
      >
        Por clasificar
      </Titulo>

      {e.fase === 'cargando' ? (
        <Esqueleto />
      ) : filas.length === 0 ? (
        <Vacio titulo="Todo tiene proyecto">
          Cuando alguien anote algo que no calce con ningún proyecto, va a esperar aquí hasta que lo ubiquen.
        </Vacio>
      ) : (
        <ul className="divide-y divide-linea-2 border-y border-linea-2">
          {filas.map(({ tarea, propuesta, otras }) => {
            const autor = porId(e.personas, tarea.creada_por);
            return (
              <li key={tarea.id} className="py-4">
                <button type="button" onClick={() => abrirTarea(tarea.id)} className="text-left font-medium hover:underline">
                  {tarea.titulo}
                </button>
                <p className="mt-0.5 text-xs text-tinta-3">
                  {autor ? `${autor.nombre}, ` : ''}
                  {haceCuanto(tarea.creado_en)}
                  {propuesta && ` · Se sugiere ${porId(e.proyectos, propuesta.id)?.nombre}: ${propuesta.motivo}`}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {[...(propuesta ? [propuesta.id] : []), ...otras].map((id, i) => (
                    <button
                      key={id}
                      type="button"
                      aria-label={`Poner en ${porId(e.proyectos, id)?.nombre}: ${tarea.titulo}`}
                      onClick={() => void clasificar([{ tarea, proyecto: id }])}
                      className={`chip ${propuesta && i === 0 ? 'border-tinta! font-semibold' : ''}`}
                    >
                      <Punto color={color(id)} />
                      <span className="truncate">{porId(e.proyectos, id)?.nombre}</span>
                    </button>
                  ))}
                  <ChipLista
                    nombre={`Otro proyecto para ${tarea.titulo}`}
                    valor={null}
                    grupos={opcionesDeProyecto(e, null)}
                    vacio={propuesta || otras.length ? 'Otro proyecto' : 'Elegir proyecto'}
                    crear="Crear proyecto…"
                    icono={<FolderPlus aria-hidden className="size-3.5 shrink-0" />}
                    alElegir={(id) => id && void clasificar([{ tarea, proyecto: id }])}
                    alCrear={() =>
                      dialogoProyecto.poner({ id: null, alGuardar: (id) => void clasificar([{ tarea, proyecto: id }]) })
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
