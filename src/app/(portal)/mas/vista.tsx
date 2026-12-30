'use client';

import { ChartGantt, ChevronRight, LogOut, Search, Settings, Users } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/componentes/Chips';
import { Titulo } from '@/componentes/Titulo';
import { salir, useAlmacen } from '@/lib/almacen';

const DESTINOS = [
  { href: '/cronograma', texto: 'Cronograma', nota: 'Las tareas con fecha, en el tiempo', Icono: ChartGantt },
  { href: '/buscar', texto: 'Buscar', nota: 'Pendientes y terminadas', Icono: Search },
  { href: '/ajustes', texto: 'Ajustes', nota: 'Categorías, contrapartes, estados y más', Icono: Settings },
];

/** Solo para quienes administran. */
const USUARIOS = { href: '/ajustes/personas', texto: 'Usuarios', nota: 'Crear cuentas, claves y permisos', Icono: Users };

export function Mas() {
  const { yo } = useAlmacen();
  const destinos = yo?.rol === 'admin' ? [...DESTINOS, USUARIOS] : DESTINOS;
  return (
    <div className="max-w-xl">
      <Titulo>Más</Titulo>
      <ul className="divide-y divide-linea-2 border-y border-linea-2">
        {destinos.map(({ href, texto, nota, Icono }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-16 items-center gap-3 py-2.5">
              <Icono aria-hidden className="size-5 shrink-0 text-tinta-2" />
              <span className="flex-1">
                <span className="block font-medium">{texto}</span>
                <span className="block text-sm text-tinta-2">{nota}</span>
              </span>
              <ChevronRight aria-hidden className="size-4 text-tinta-3" />
            </Link>
          </li>
        ))}
      </ul>
      {yo && (
        <div className="mt-8 flex items-center gap-3">
          <Avatar persona={yo} grande />
          <span className="flex-1 font-medium">{yo.nombre}</span>
          <button type="button" className="boton boton-texto" onClick={() => void salir()}>
            <LogOut aria-hidden className="size-4" /> Salir
          </button>
        </div>
      )}
    </div>
  );
}
