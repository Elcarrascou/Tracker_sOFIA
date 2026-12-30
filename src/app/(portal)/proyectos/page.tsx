import type { Metadata } from 'next';
import { Proyectos } from './vista';

export const metadata: Metadata = { title: 'Proyectos' };

export default function Pagina() {
  return <Proyectos />;
}
