import type { Metadata } from 'next';
import { Entrar } from './vista';

export const metadata: Metadata = { title: 'Entrar' };

export default function Pagina() {
  return <Entrar />;
}
