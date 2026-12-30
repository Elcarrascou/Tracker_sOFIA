'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { Antiguas } from '@/componentes/Antiguas';
import { ListaTareas, Seccion, Vacio } from '@/componentes/Tareas';
import { Titulo } from '@/componentes/Titulo';
import { porId, useAlmacen } from '@/lib/almacen';
import { buscarTareas } from '@/lib/vistas';

export function Buscar() {
  const e = useAlmacen();
  const [texto, setTexto] = useState('');
  const consulta = useDeferredValue(texto.trim());

  const { abiertas, terminadas } = useMemo(() => {
    const halladas = buscarTareas(e.tareas, consulta, (t) =>
      [
        porId(e.proyectos, t.proyecto_id)?.nombre,
        porId(e.personas, t.responsable_id)?.nombre,
        porId(e.contrapartes, t.contraparte_id)?.nombre,
        porId(e.tipos, t.tipo_id)?.nombre,
      ].join(' '),
    );
    return {
      abiertas: halladas.filter((t) => !t.completada_en),
      terminadas: halladas.filter((t) => t.completada_en),
    };
  }, [e.tareas, e.proyectos, e.personas, e.contrapartes, e.tipos, consulta]);
  const nada = !!consulta && !abiertas.length && !terminadas.length;

  return (
    <div className="max-w-4xl">
      <Titulo>Buscar</Titulo>
      <input
        type="search"
        autoFocus
        aria-label="Buscar tareas"
        placeholder="Una palabra, un proyecto, una persona…"
        value={texto}
        onChange={(ev) => setTexto(ev.target.value)}
        className="campo"
      />
      <p role="status" className="sr-only">
        {consulta && `${abiertas.length + terminadas.length} tareas encontradas`}
      </p>
      <div className="mt-6">
        {abiertas.length > 0 && (
          <Seccion titulo="Pendientes" cuenta={abiertas.length}>
            <ListaTareas tareas={abiertas} />
          </Seccion>
        )}
        {terminadas.length > 0 && (
          <Seccion titulo="Terminadas" cuenta={terminadas.length}>
            <ListaTareas tareas={terminadas} />
          </Seccion>
        )}
        {nada && (
          <Vacio titulo={`Nada con “${consulta}”`}>
            Se busca en el título, el proyecto, la persona a cargo y la contraparte. Prueba con menos palabras.
          </Vacio>
        )}
        {consulta.length >= 3 && <Antiguas consulta={consulta} />}
      </div>
    </div>
  );
}
