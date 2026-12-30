'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { MAESTRAS, Mantenedor, type TablaMaestra } from '@/componentes/Mantenedor';
import { Vacio } from '@/componentes/Tareas';

export function MaestraVista() {
  const { maestra } = useParams<{ maestra: string }>();
  return (
    <>
      <Link href="/ajustes" className="boton boton-texto -ml-3 mb-2">
        <ArrowLeft size={18} aria-hidden />
        Ajustes
      </Link>
      {Object.hasOwn(MAESTRAS, maestra) ? (
        <Mantenedor key={maestra} tabla={maestra as TablaMaestra} />
      ) : (
        <Vacio titulo="Esta lista no existe">Vuelve a Ajustes para ver las que hay.</Vacio>
      )}
    </>
  );
}
