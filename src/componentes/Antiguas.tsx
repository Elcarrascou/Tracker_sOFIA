'use client';

import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { avisar, cargar, explicar, porId, recortar, useAlmacen } from '@/lib/almacen';
import { diaLocal, fechaCorta } from '@/lib/fechas';
import { sb } from '@/lib/supabase';

interface Antigua {
  id: string;
  titulo: string;
  proyecto_id: string | null;
  completada_en: string;
}

const PAGINA = 50;
const DIAS_VIGENTES = 90;

async function buscar(filtro: { proyectoId?: string; consulta?: string }, desde: number) {
  const corte = new Date(Date.now() - DIAS_VIGENTES * 86_400_000).toISOString();
  let q = sb()
    .from('tareas')
    .select('id, titulo, proyecto_id, completada_en')
    .is('eliminada_en', null)
    .is('padre_id', null)
    .lt('completada_en', corte);
  if (filtro.proyectoId) q = q.eq('proyecto_id', filtro.proyectoId);
  if (filtro.consulta) q = q.ilike('titulo', `%${filtro.consulta.replace(/[\\%_]/g, '\\$&')}%`);
  return q.order('completada_en', { ascending: false }).range(desde, desde + PAGINA - 1);
}

/** Tareas terminadas hace más de 90 días: no viven en memoria, se piden al abrirlas. */
export function Antiguas({ proyectoId, consulta, total }: { proyectoId?: string; consulta?: string; total?: number }) {
  const e = useAlmacen();
  const [filas, setFilas] = useState<Antigua[] | null>(null);
  const [quedan, setQuedan] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function pedir(desde: number) {
    setOcupado(true);
    const { data, error, status } = await buscar({ proyectoId, consulta }, desde);
    setOcupado(false);
    if (error) {
      avisar(explicar(error, status), { tono: 'error' });
      return;
    }
    setFilas((previas) => (desde === 0 ? data : [...(previas ?? []), ...data]));
    setQuedan(data.length === PAGINA);
  }

  useEffect(() => {
    if (!consulta) return;
    let vigente = true;
    void buscar({ consulta }, 0).then(({ data }) => {
      if (!vigente) return;
      setFilas(data ?? []);
      setQuedan((data?.length ?? 0) === PAGINA);
    });
    return () => {
      vigente = false;
    };
  }, [consulta]);

  async function reabrir(t: Antigua) {
    const inicial = e.estados.find((x) => x.es_inicial);
    if (!inicial) return;
    const { data, error, status } = await sb().from('tareas').update({ estado_id: inicial.id }).eq('id', t.id).select('id');
    if (error || data.length === 0) {
      avisar(explicar(error, status), { tono: 'error' });
      return;
    }
    setFilas((previas) => previas?.filter((x) => x.id !== t.id) ?? null);
    await cargar();
    avisar(`«${recortar(t.titulo)}» volvió a pendientes`);
  }

  if (!filas) {
    if (consulta || !total) return null;
    return (
      <button type="button" className="boton boton-texto mt-3 -ml-2" disabled={ocupado} onClick={() => void pedir(0)}>
        {ocupado ? 'Buscando…' : `Ver ${total} ${total === 1 ? 'más antigua' : 'más antiguas'}`}
      </button>
    );
  }
  if (filas.length === 0) return null;

  return (
    <section className="mt-6">
      <h3 className="text-sm font-semibold text-tinta-2">Terminadas hace más de tres meses</h3>
      <ul className="mt-1 divide-y divide-linea-2">
        {filas.map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1 wrap-anywhere">
              {t.titulo}
              {consulta && <span className="block text-xs text-tinta-3">{porId(e.proyectos, t.proyecto_id)?.nombre ?? 'Por clasificar'}</span>}
            </span>
            <span className="shrink-0 text-xs text-tinta-3">{fechaCorta(diaLocal(t.completada_en), e.hoy)}</span>
            <button type="button" className="icono shrink-0" onClick={() => void reabrir(t)} title="Reabrir">
              <RotateCcw aria-hidden className="size-4" />
              <span className="sr-only">Reabrir «{t.titulo}»</span>
            </button>
          </li>
        ))}
      </ul>
      {quedan && (
        <button type="button" className="boton boton-texto mt-2 -ml-2" disabled={ocupado} onClick={() => void pedir(filas.length)}>
          {ocupado ? 'Buscando…' : 'Ver más'}
        </button>
      )}
    </section>
  );
}
