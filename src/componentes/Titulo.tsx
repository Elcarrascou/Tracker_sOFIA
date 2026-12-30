import type { ReactNode } from 'react';

export function Titulo({ children, bajada, acciones }: { children: ReactNode; bajada?: ReactNode; acciones?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-[-0.01em] text-balance md:text-2xl">{children}</h1>
        {bajada && <p className="mt-1 max-w-[65ch] text-pretty text-tinta-2">{bajada}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </header>
  );
}
