import type { Metadata } from 'next';
import { Cronograma } from './vista';

export const metadata: Metadata = { title: 'Cronograma' };

export default function Pagina() {
  return <Cronograma />;
}
