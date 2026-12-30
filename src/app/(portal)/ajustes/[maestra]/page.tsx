import type { Metadata } from 'next';
import { MaestraVista } from './vista';

export const metadata: Metadata = { title: 'Ajustes' };

export default function Pagina() {
  return <MaestraVista />;
}
