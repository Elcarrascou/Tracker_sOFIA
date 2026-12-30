import type { Metadata } from 'next';
import { ProyectoVista } from './vista';

export const metadata: Metadata = { title: 'Proyecto' };

export default function Pagina() {
  return <ProyectoVista />;
}
