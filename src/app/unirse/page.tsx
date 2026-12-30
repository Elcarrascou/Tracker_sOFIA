import type { Metadata } from 'next';
import { Unirse } from './vista';

export const metadata: Metadata = { title: 'Tu invitación', robots: { index: false } };

export default function Pagina() {
  return <Unirse />;
}
