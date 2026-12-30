'use client';

import {
  ChartGantt,
  CloudOff,
  Ellipsis,
  Folders,
  Inbox,
  LogOut,
  Plus,
  Search,
  Settings,
  Sun,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { cargar, cerrarAviso, porId, recogerDevuelto, salir, useAlmacen, type Aviso, type Estado } from '@/lib/almacen';
import { borrador, dialogoProyecto, ESCRITORIO, hojaAnotar, useMedia } from '@/lib/ui';
import { avances, porClasificar, proyectosPorCategoria } from '@/lib/vistas';
import { Captura } from './Captura';
import { Avatar, Punto } from './Chips';
import { Detalle } from './Detalle';
import { DialogoProyecto } from './DialogoProyecto';

const enRuta = (ruta: string, href: string) => (href === '/' ? ruta === '/' : ruta === href || ruta.startsWith(`${href}/`));

export function Marco({ children }: { children: ReactNode }) {
  const e = useAlmacen();
  const router = useRouter();
  const escritorio = useMedia(ESCRITORIO);
  const hoja = hojaAnotar.usar();
  const tarea = useSearchParams().get('tarea');
  const abierta = !!tarea && e.fase === 'listo';

  useEffect(() => {
    if (e.fase === 'sin_sesion') router.replace('/entrar');
  }, [e.fase, router]);

  // Si la base rechaza una tarea, su texto vuelve al campo: nada de lo escrito se pierde.
  useEffect(() => {
    if (!e.devuelto) return;
    const { texto, ajustes } = borrador.leer();
    borrador.poner({ texto: [texto, recogerDevuelto()].filter(Boolean).join('\n'), ajustes });
  }, [e.devuelto]);

  useEffect(() => {
    const atajos = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || (ev.target as HTMLElement).closest('input, textarea, select, dialog')) return;
      if (ev.key === 'n') {
        ev.preventDefault();
        if (matchMedia(ESCRITORIO).matches) document.querySelector<HTMLElement>('[data-captura=franja]')?.focus();
        else hojaAnotar.poner(true);
      } else if (ev.key === '/') {
        ev.preventDefault();
        router.push('/buscar');
      }
    };
    document.addEventListener('keydown', atajos);
    return () => document.removeEventListener('keydown', atajos);
  }, [router]);

  useEffect(() => {
    if (escritorio && hoja) hojaAnotar.poner(false);
  }, [escritorio, hoja]);

  // Camino a /entrar: sin esto se alcanzaría a ver el portal vacío, como si no hubiera nada anotado.
  if (e.fase === 'sin_sesion') return <div aria-busy="true" className="min-h-dvh" />;
  if (e.fase === 'sin_acceso') return <SinAcceso />;

  return (
    <>
      <div
        inert={!escritorio && (hoja || abierta)}
        className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]"
      >
        <a
          href="#contenido"
          className="boton sr-only bg-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-(--z-aviso) focus:px-3.5"
        >
          Ir al contenido
        </a>
        <Lateral e={e} />
        <div className="min-w-0">
          <div className="sticky top-0 z-(--z-franja) hidden bg-rojo px-8 py-4 md:block">
            <div className="max-w-4xl">
              <Captura />
            </div>
          </div>
          <main
            id="contenido"
            tabIndex={-1}
            className={`px-4 pt-5 pb-[calc(var(--barra)+2rem)] outline-none md:px-8 md:pt-7 md:pb-16 ${abierta ? 'xl:pr-[29rem]' : ''}`}
          >
            <SinConexion e={e} />
            {e.fase === 'error' ? <NoCargo /> : children}
          </main>
        </div>
        <BarraInferior e={e} />
      </div>
      {hoja && !escritorio && <HojaAnotar />}
      {abierta && <Detalle key={tarea} id={tarea} />}
      <DialogoProyecto />
      <Avisos avisos={e.avisos} />
    </>
  );
}

const PRINCIPALES: { href: string; texto: string; Icono: LucideIcon }[] = [
  { href: '/', texto: 'Hoy', Icono: Sun },
  { href: '/por-clasificar', texto: 'Por clasificar', Icono: Inbox },
  { href: '/proyectos', texto: 'Proyectos', Icono: Folders },
  { href: '/cronograma', texto: 'Cronograma', Icono: ChartGantt },
  { href: '/buscar', texto: 'Buscar', Icono: Search },
  { href: '/ajustes', texto: 'Ajustes', Icono: Settings },
];

/** Solo para quienes administran. */
const USUARIOS = { href: '/ajustes/personas', texto: 'Usuarios', Icono: Users };

function Lateral({ e }: { e: Estado }) {
  const ruta = usePathname();
  const pendientes = porClasificar(e.tareas).length;
  const destinos = e.yo?.rol === 'admin' ? [...PRINCIPALES, USUARIOS] : PRINCIPALES;
  // Un destino más preciso le gana al que lo contiene: Usuarios vive dentro de Ajustes.
  const actual = destinos.filter((d) => enRuta(ruta, d.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const avance = avances(e.tareas, e.antiguas, e.hoy);
  const grupos = proyectosPorCategoria(
    e.proyectos.filter((p) => p.activo),
    e.categorias,
  );
  return (
    <div className="sticky top-0 hidden h-dvh flex-col bg-fondo md:flex">
      <Link href="/" className="flex items-baseline gap-2 px-5 pt-6 pb-4">
        <span className="text-xl font-extrabold tracking-[-0.02em]">Al día</span>
        <span className="text-sm text-tinta-3">Productos TV</span>
      </Link>
      <nav aria-label="Principal" className="px-2.5">
        {destinos.map(({ href, texto, Icono }) => {
          // Un proyecto abierto ya se marca en la lista de abajo.
          const aqui = href === '/proyectos' ? ruta === href : href === actual;
          return (
            <Link
              key={href}
              href={href}
              aria-current={aqui ? 'page' : undefined}
              className="flex min-h-9 items-center gap-2.5 rounded-chico px-2.5 text-tinta-2 transition-colors hover:bg-linea-2 hover:text-tinta aria-[current=page]:bg-linea aria-[current=page]:font-semibold aria-[current=page]:text-tinta"
            >
              <Icono aria-hidden className="size-4.5 shrink-0" />
              {texto}
              {href === '/por-clasificar' && pendientes > 0 && <span className="ml-auto text-sm font-semibold">{pendientes}</span>}
            </Link>
          );
        })}
      </nav>
      <nav aria-label="Proyectos" className="mt-5 min-h-0 flex-1 overflow-y-auto px-2.5 pb-4">
        <div className="flex items-center justify-between pr-1 pl-2.5">
          <h2 className="text-sm font-semibold">Proyectos</h2>
          <button
            type="button"
            className="icono size-7!"
            disabled={e.fase !== 'listo'}
            onClick={() => dialogoProyecto.poner({ id: null })}
          >
            <Plus aria-hidden className="size-4" />
            <span className="sr-only">Crear proyecto</span>
          </button>
        </div>
        {grupos.map(({ categoria, proyectos }) => (
          <div key={categoria?.id ?? 'sin'} className="mt-1.5">
            <h3 className="px-2.5 py-1 text-xs text-tinta-3">{categoria?.nombre ?? 'Sin categoría'}</h3>
            {proyectos.map((p) => {
              const a = avance.get(p.id);
              const quedan = a ? a.total - a.terminadas : 0;
              return (
                <Link
                  key={p.id}
                  href={`/proyectos/${p.id}`}
                  aria-current={enRuta(ruta, `/proyectos/${p.id}`) ? 'page' : undefined}
                  className="flex min-h-8 items-center gap-2.5 rounded-chico px-2.5 py-1 text-sm text-tinta-2 transition-colors hover:bg-linea-2 hover:text-tinta aria-[current=page]:bg-linea aria-[current=page]:font-semibold aria-[current=page]:text-tinta"
                >
                  <Punto color={categoria?.color} />
                  <span className="min-w-0 flex-1 truncate" title={p.nombre}>
                    {p.nombre}
                  </span>
                  {quedan > 0 && (
                    <span className="text-xs">
                      {quedan}
                      <span className="sr-only">{quedan === 1 ? ' pendiente' : ' pendientes'}</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      {e.yo && (
        <div className="flex items-center gap-2.5 border-t border-linea px-5 py-3">
          <Avatar persona={e.yo} grande />
          <span className="min-w-0 flex-1 truncate font-medium">{e.yo.nombre}</span>
          <button type="button" className="icono" onClick={() => void salir()} title="Salir">
            <LogOut aria-hidden className="size-4.5" />
            <span className="sr-only">Salir</span>
          </button>
        </div>
      )}
    </div>
  );
}

function BarraInferior({ e }: { e: Estado }) {
  const ruta = usePathname();
  const pendientes = porClasificar(e.tareas).length;
  const enMas = ['/mas', '/cronograma', '/buscar', '/ajustes'].some((r) => enRuta(ruta, r));
  const enlace = (href: string, texto: string, Icono: LucideIcon, aqui: boolean, cuenta = 0) => (
    <Link
      href={href}
      aria-current={aqui ? 'page' : undefined}
      className="relative flex flex-1 flex-col items-center justify-center gap-0.5 text-xs text-tinta-3 aria-[current=page]:font-bold aria-[current=page]:text-tinta"
    >
      <span className="relative">
        <Icono aria-hidden className="size-5.5" />
        {cuenta > 0 && (
          <span className="absolute -top-1.5 left-3.5 min-w-4.5 rounded-full bg-tinta px-1 text-center text-[0.6875rem] leading-4.5 font-bold text-white">
            {cuenta > 99 ? '99+' : cuenta}
          </span>
        )}
      </span>
      {texto}
    </Link>
  );
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-(--z-barra) flex h-(--barra) border-t border-linea bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {enlace('/', 'Hoy', Sun, ruta === '/')}
      {enlace('/por-clasificar', 'Clasificar', Inbox, enRuta(ruta, '/por-clasificar'), pendientes)}
      <div className="flex flex-1 items-center justify-center">
        <button
          type="button"
          // Se pinta en el mismo toque para que el celular abra el teclado de inmediato.
          onClick={() => flushSync(() => hojaAnotar.poner(true))}
          className="flex h-12 w-full max-w-18 flex-col items-center justify-center rounded-medio bg-rojo text-xs font-bold text-white active:bg-rojo-hondo"
        >
          <Plus aria-hidden className="size-5" strokeWidth={2.5} />
          Anotar
        </button>
      </div>
      {enlace('/proyectos', 'Proyectos', Folders, enRuta(ruta, '/proyectos'))}
      {enlace('/mas', 'Más', Ellipsis, enMas)}
    </nav>
  );
}

function HojaAnotar() {
  // El teclado del celular tapa la mitad de abajo: todo lo necesario va arriba.
  return (
    <section
      aria-label="Anotar"
      onKeyDown={(ev) => ev.key === 'Escape' && hojaAnotar.poner(false)}
      className="fixed inset-0 z-(--z-hoja) animate-subir overflow-y-auto bg-rojo px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-6"
    >
      <div className="mb-1 flex items-center justify-between pl-2 text-white">
        <h2 className="text-lg font-bold">Anotar</h2>
        <button
          type="button"
          onClick={() => hojaAnotar.poner(false)}
          className="grid size-11 place-items-center rounded-chico active:bg-rojo-hondo"
        >
          <X aria-hidden className="size-5.5" />
          <span className="sr-only">Cerrar</span>
        </button>
      </div>
      <Captura enHoja />
    </section>
  );
}

function SinConexion({ e }: { e: Estado }) {
  if (e.fase !== 'listo' || (e.enLinea && !e.cola.length)) return null;
  // Un envío normal dura menos de un segundo: solo se avisa cuando no hay conexión.
  if (e.enLinea) return null;
  const n = e.cola.length;
  return (
    <p role="status" className="mb-5 flex items-start gap-2.5 rounded-medio bg-linea-2 px-3.5 py-2.5 text-sm">
      <CloudOff aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        Sin conexión. Puedes seguir anotando
        {n > 0 ? `: ${n === 1 ? 'hay 1 tarea guardada' : `hay ${n} tareas guardadas`} en este equipo y se envía al volver.` : '; se envía al volver.'}
      </span>
    </p>
  );
}

function NoCargo() {
  return (
    <div className="max-w-md py-10">
      <h1 className="text-xl font-bold">No se pudieron cargar las tareas</h1>
      <p className="mt-2 text-tinta-2">Revisa tu conexión y vuelve a intentar. Lo que ya anotaste sigue guardado.</p>
      <button type="button" className="boton boton-suave mt-5" onClick={() => void cargar()}>
        Reintentar
      </button>
    </div>
  );
}

function SinAcceso() {
  return (
    <main className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-xl font-bold">Tu cuenta no está en el equipo</h1>
      <p className="mt-2 text-tinta-2">Pide a quien administra el portal que revise tu usuario.</p>
      <button type="button" className="boton boton-suave mt-5" onClick={() => void salir()}>
        Salir
      </button>
    </main>
  );
}

function Avisos({ avisos }: { avisos: readonly Aviso[] }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--barra)+0.75rem)] z-(--z-aviso) flex flex-col items-center gap-2 md:bottom-6"
    >
      {avisos.map((a) => (
        <AvisoFlotante key={a.id} aviso={a} />
      ))}
    </div>
  );
}

function AvisoFlotante({ aviso }: { aviso: Aviso }) {
  const encima = useRef(false);
  useEffect(() => {
    let queda = aviso.tono === 'error' ? 10 : 7;
    const reloj = setInterval(() => {
      if (!encima.current && --queda <= 0) cerrarAviso(aviso.id);
    }, 1000);
    return () => clearInterval(reloj);
  }, [aviso]);
  const { accion } = aviso;
  return (
    <div
      onPointerEnter={() => (encima.current = true)}
      onPointerLeave={() => (encima.current = false)}
      onFocus={() => (encima.current = true)}
      onBlur={() => (encima.current = false)}
      className="pointer-events-auto flex max-w-lg animate-subir items-center gap-1 rounded-medio bg-tinta py-1 pr-1 pl-4 text-white shadow-aviso"
    >
      <p className="py-2 text-sm font-medium">{aviso.texto}</p>
      {accion && (
        <button
          type="button"
          className="ml-2 min-h-9 shrink-0 rounded-chico px-2.5 text-sm font-bold whitespace-nowrap underline underline-offset-3 hover:bg-tinta-2 focus-visible:outline-white pointer-coarse:min-h-11"
          onClick={() => {
            cerrarAviso(aviso.id);
            accion.hacer();
          }}
        >
          {accion.texto}
        </button>
      )}
      <button
        type="button"
        className="grid size-9 shrink-0 place-items-center rounded-chico hover:bg-tinta-2 focus-visible:outline-white pointer-coarse:size-11"
        onClick={() => cerrarAviso(aviso.id)}
      >
        <X aria-hidden className="size-4" />
        <span className="sr-only">Cerrar aviso</span>
      </button>
    </div>
  );
}

export function nombreDeProyecto(e: Estado, id: string | null): string {
  return porId(e.proyectos, id)?.nombre ?? 'Por clasificar';
}
