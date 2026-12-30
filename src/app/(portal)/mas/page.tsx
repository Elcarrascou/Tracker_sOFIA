import type { Metadata } from 'next';
import { Mas } from './vista';

export const metadata: Metadata = { title: 'Más' };

export default function Pagina() {
  return <Mas />;
}
