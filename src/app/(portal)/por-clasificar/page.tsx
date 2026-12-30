import type { Metadata } from 'next';
import { PorClasificar } from './vista';

export const metadata: Metadata = { title: 'Por clasificar' };

export default function Pagina() {
  return <PorClasificar />;
}
