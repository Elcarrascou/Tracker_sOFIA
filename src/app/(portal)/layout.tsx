'use client';

import { Suspense, useEffect, type ReactNode } from 'react';
import { Marco } from '@/componentes/Marco';
import { iniciar } from '@/lib/almacen';

export default function Portal({ children }: { children: ReactNode }) {
  useEffect(iniciar, []);
  return (
    <Suspense>
      <Marco>{children}</Marco>
    </Suspense>
  );
}
