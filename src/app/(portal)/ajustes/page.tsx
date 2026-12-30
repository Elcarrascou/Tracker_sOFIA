import type { Metadata } from 'next';
import { Ajustes } from './vista';

export const metadata: Metadata = { title: 'Ajustes' };

export default function Pagina() {
  return <Ajustes />;
}
