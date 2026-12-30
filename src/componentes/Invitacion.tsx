'use client';

import { Copy, Link2 } from 'lucide-react';
import { useId, useState } from 'react';
import { avisar, explicar } from '@/lib/almacen';
import { sb } from '@/lib/supabase';
import type { Persona } from '@/lib/tipos';

/** Crea el link personal con que alguien del equipo elige su correo y su clave. */
export function Invitacion({ persona }: { persona: Persona }) {
  const id = useId();
  const [link, setLink] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tieneCuenta = persona.user_id !== null;

  const crear = async () => {
    setOcupada(true);
    setError(null);
    const r = await sb().rpc('crear_invitacion', { p_persona_id: persona.id });
    setOcupada(false);
    if (r.error) setError(explicar(r.error, r.status));
    else setLink(`${window.location.origin}/unirse#${r.data as string}`);
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link!);
      avisar('Link copiado');
    } catch {
      avisar('No se pudo copiar. Selecciona el link y cópialo a mano.', { tono: 'error' });
    }
  };

  return (
    <div className="rounded-medio bg-fondo p-4">
      <p className="font-medium">{tieneCuenta ? 'Ya tiene cuenta' : 'Invitar al portal'}</p>
      <p className="mt-1 text-sm text-pretty text-tinta-2">
        {tieneCuenta
          ? `Si ${persona.nombre} olvidó su clave, mándale un link nuevo para elegir otra.`
          : `Mándale un link a ${persona.nombre} para que elija su correo y su clave.`}
      </p>
      {link ? (
        <div className="mt-3">
          <label htmlFor={id} className="text-sm font-medium">
            Link para {persona.nombre}
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={id}
              readOnly
              className="campo min-w-0 flex-1"
              value={link}
              onFocus={(ev) => ev.target.select()}
              aria-describedby={`${id}-nota`}
            />
            <button type="button" className="boton boton-suave" onClick={() => void copiar()}>
              <Copy size={16} aria-hidden />
              Copiar
            </button>
          </div>
          <p id={`${id}-nota`} className="mt-2 text-sm text-pretty text-tinta-2">
            Sirve una sola vez y vence en 7 días. Mándaselo solo a {persona.nombre}: quien lo abra entra con su nombre.
          </p>
        </div>
      ) : (
        <button type="button" className="boton boton-suave mt-3" disabled={ocupada} onClick={() => void crear()}>
          <Link2 size={17} aria-hidden />
          {ocupada ? 'Creando…' : tieneCuenta ? 'Crear link para cambiar la clave' : 'Crear link de invitación'}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-rojo-fuerte">
          {error}
        </p>
      )}
    </div>
  );
}
