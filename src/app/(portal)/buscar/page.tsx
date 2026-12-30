import type { Metadata } from 'next';
import { Buscar } from './vista';

export const metadata: Metadata = { title: 'Buscar' };

export default function Pagina() {
  return <Buscar />;
}
