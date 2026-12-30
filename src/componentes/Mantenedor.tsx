'use client';

import { ArrowDown, ArrowUp, Pencil, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Avatar, Punto } from '@/componentes/Chips';
import { Campo, Claves, colorLibre, Paleta } from '@/componentes/Campos';
import { CamposDeCuenta } from '@/componentes/Cuenta';
import { Seccion, Vacio } from '@/componentes/Tareas';
import { Titulo } from '@/componentes/Titulo';
import {
  avisar,
  eliminarMaestra,
  guardarCuenta,
  guardarMaestra,
  reordenarMaestra,
  useAlmacen,
  type Estado,
} from '@/lib/almacen';
import { sugerirClaves } from '@/lib/clasificador';
import {
  claveValida,
  normalizarUsuario,
  PROBLEMA_CLAVE,
  PROBLEMA_USUARIO,
  sugerirUsuario,
  usuarioValido,
} from '@/lib/cuenta';
import type { Contraparte, EstadoTarea, Persona, Tarea, TipoTarea } from '@/lib/tipos';

export type TablaMaestra = 'categorias' | 'contrapartes' | 'tipos' | 'estados' | 'prioridades' | 'personas';

interface Definicion {
  titulo: string;
  /** Nombre en singular, para botones y mensajes. */
  uno: string;
  nueva: string;
  bajada: string;
  largo: number;
  conColor: boolean;
  /** Ayuda del campo de palabras clave; sin ella, la lista no clasifica por palabras. */
  claves?: string;
  conInicial: boolean;
  soloAdmin?: boolean;
}

export const MAESTRAS: Record<TablaMaestra, Definicion> = {
  categorias: {
    titulo: 'Categorías',
    uno: 'categoría',
    nueva: 'Nueva categoría',
    bajada: 'Agrupan los proyectos. Crea una cuando aparezca un frente de trabajo nuevo.',
    largo: 60,
    conColor: true,
    conInicial: false,
  },
  contrapartes: {
    titulo: 'Contrapartes',
    uno: 'contraparte',
    nueva: 'Nueva contraparte',
    bajada: 'Las áreas de la empresa y los proveedores con los que hay que coordinar cada tarea.',
    largo: 60,
    conColor: false,
    claves: 'Si una tarea nombra alguna de estas palabras, queda asociada a esta contraparte.',
    conInicial: false,
  },
  tipos: {
    titulo: 'Tipos de tarea',
    uno: 'tipo',
    nueva: 'Nuevo tipo',
    bajada: 'Distinguen una tarea del día a día de una necesidad levantada o una contingencia.',
    largo: 40,
    conColor: true,
    claves: 'Si una tarea nombra alguna de estas palabras, queda con este tipo.',
    conInicial: true,
  },
  estados: {
    titulo: 'Estados de avance',
    uno: 'estado',
    nueva: 'Nuevo estado',
    bajada: 'Los pasos por los que pasa una tarea desde que se anota hasta que se termina.',
    largo: 40,
    conColor: true,
    conInicial: true,
  },
  prioridades: {
    titulo: 'Prioridades',
    uno: 'prioridad',
    nueva: 'Nueva prioridad',
    bajada: 'De la más urgente a la que puede esperar. El orden de esta lista ordena las tareas.',
    largo: 40,
    conColor: true,
    claves: 'Si una tarea nombra alguna de estas palabras, queda con esta prioridad.',
    conInicial: true,
  },
  personas: {
    titulo: 'Usuarios',
    uno: 'usuario',
    nueva: 'Crear usuario',
    bajada: 'Quiénes entran al portal y reciben tareas. Aquí se definen su usuario, su clave y sus permisos.',
    largo: 60,
    conColor: true,
    conInicial: false,
    soloAdmin: true,
  },
};

const TIPOS_DE_ESTADO = [
  { id: 'pendiente', nombre: 'Por hacer' },
  { id: 'en_curso', nombre: 'En curso' },
  { id: 'bloqueada', nombre: 'En espera de alguien' },
  { id: 'terminada', nombre: 'Terminada' },
] as const;

const AMBITOS = [
  { id: 'interna', nombre: 'Área de la empresa' },
  { id: 'externa', nombre: 'Externa' },
] as const;

const ROLES = [
  { id: 'miembro', nombre: 'Miembro' },
  { id: 'admin', nombre: 'Administra' },
] as const;

/** Lo que puede traer una fila, venga de la tabla que venga. */
interface Fila {
  id: string;
  nombre: string;
  activo: boolean;
  orden: number;
  color?: string;
  palabras_clave?: readonly string[];
  apodos?: readonly string[];
  es_inicial?: boolean;
  tipo?: EstadoTarea['tipo'];
  ambito?: Contraparte['ambito'];
  rol?: Persona['rol'];
  usuario?: string | null;
}

const EN_TAREA: Partial<Record<TablaMaestra, keyof Tarea>> = {
  contrapartes: 'contraparte_id',
  tipos: 'tipo_id',
  estados: 'estado_id',
  prioridades: 'prioridad_id',
  personas: 'responsable_id',
};

function contarUso(e: Estado, tabla: TablaMaestra): Map<string, number> {
  const uso = new Map<string, number>();
  const sumar = (id: unknown) => {
    if (typeof id === 'string') uso.set(id, (uso.get(id) ?? 0) + 1);
  };
  if (tabla === 'categorias') {
    for (const p of e.proyectos) if (p.activo) sumar(p.categoria_id);
  } else {
    const campo = EN_TAREA[tabla]!;
    for (const t of e.tareas.values()) if (!t.completada_en) sumar(t[campo]);
  }
  return uso;
}

function textoDeUso(tabla: TablaMaestra, n: number): string | null {
  if (!n) return null;
  if (tabla === 'categorias') return n === 1 ? '1 proyecto' : `${n} proyectos`;
  return n === 1 ? '1 tarea abierta' : `${n} tareas abiertas`;
}

export function Mantenedor({ tabla }: { tabla: TablaMaestra }) {
  const def = MAESTRAS[tabla];
  const e = useAlmacen();
  const filas = e[tabla] as unknown as readonly Fila[];
  const activas = filas.filter((f) => f.activo);
  const archivadas = filas.filter((f) => !f.activo);
  const uso = useMemo(() => contarUso(e, tabla), [e, tabla]);
  const puedeEditar = !def.soloAdmin || e.yo?.rol === 'admin';

  /** 'nueva', el id de la fila abierta, o nada. */
  const [abierta, setAbierta] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const enfocar = useRef<string[]>([]);

  // Al cerrar una ficha o mover una fila, el foco vuelve al botón que la originó.
  useEffect(() => {
    for (const id of enfocar.current) {
      const boton = document.getElementById(id) as HTMLButtonElement | null;
      if (boton && !boton.disabled) {
        boton.focus();
        break;
      }
    }
    enfocar.current = [];
  });

  const cerrar = (id: string) => {
    enfocar.current = [`editar-${id}`, 'agregar'];
    setAbierta(null);
  };

  const mover = async (i: number, paso: -1 | 1) => {
    const ids = activas.map((f) => f.id);
    const id = ids[i]!;
    ids.splice(i, 1);
    ids.splice(i + paso, 0, id);
    enfocar.current = paso === -1 ? [`subir-${id}`, `bajar-${id}`] : [`bajar-${id}`, `subir-${id}`];
    setAnuncio(`${activas[i]!.nombre}: lugar ${i + paso + 1} de ${ids.length}`);
    const r = await reordenarMaestra(tabla, ids);
    if (!r.ok) avisar(r.error, { tono: 'error' });
  };

  const restaurar = async (f: Fila) => {
    const r = await guardarMaestra(tabla, f.id, { activo: true });
    if (r.ok) avisar(`${f.nombre} vuelve a estar disponible`);
    else avisar(r.error, { tono: 'error' });
  };

  const fila = (f: Fila, i: number) => {
    if (abierta === f.id) {
      return (
        <li key={f.id} className="py-4">
          <Ficha tabla={tabla} fila={f} filas={filas} enUso={(uso.get(f.id) ?? 0) > 0} alCerrar={() => cerrar(f.id)} />
        </li>
      );
    }
    const datos = [
      tabla === 'estados' && TIPOS_DE_ESTADO.find((t) => t.id === f.tipo)?.nombre,
      tabla === 'contrapartes' && AMBITOS.find((a) => a.id === f.ambito)?.nombre,
      tabla === 'personas' && (f.usuario ? `Entra como ${f.usuario}` : 'Sin cuenta'),
      tabla === 'personas' && f.rol === 'admin' && 'Administra',
      f.es_inicial && 'Para tareas nuevas',
      textoDeUso(tabla, uso.get(f.id) ?? 0),
    ].filter(Boolean);
    return (
      <li key={f.id} className="flex min-h-15 items-center gap-3 py-2">
        <Muestra tabla={tabla} fila={f} />
        <div className="min-w-0 flex-1">
          <p className="font-medium wrap-anywhere">{f.nombre}</p>
          {datos.length > 0 && <p className="text-sm text-tinta-2">{datos.join(' · ')}</p>}
        </div>
        {puedeEditar && (
          <div className="flex flex-none items-center">
            <button
              type="button"
              id={`subir-${f.id}`}
              className="icono"
              disabled={i === 0}
              onClick={() => void mover(i, -1)}
              aria-label={`Subir ${f.nombre}`}
              title="Subir"
            >
              <ArrowUp size={18} aria-hidden />
            </button>
            <button
              type="button"
              id={`bajar-${f.id}`}
              className="icono"
              disabled={i === activas.length - 1}
              onClick={() => void mover(i, 1)}
              aria-label={`Bajar ${f.nombre}`}
              title="Bajar"
            >
              <ArrowDown size={18} aria-hidden />
            </button>
            <button
              type="button"
              id={`editar-${f.id}`}
              className="icono"
              onClick={() => setAbierta(f.id)}
              aria-label={`Editar ${f.nombre}`}
              title="Editar"
            >
              <Pencil size={17} aria-hidden />
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      <Titulo
        bajada={def.bajada}
        acciones={
          puedeEditar &&
          abierta !== 'nueva' && (
            <button type="button" id="agregar" className="boton boton-suave" onClick={() => setAbierta('nueva')}>
              <Plus size={18} aria-hidden />
              {def.nueva}
            </button>
          )
        }
      >
        {def.titulo}
      </Titulo>
      {!puedeEditar && (
        <p className="mt-4 text-sm text-tinta-2">Solo quienes administran el portal pueden cambiar esta lista.</p>
      )}
      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>

      {abierta === 'nueva' && (
        <div className="mt-5 border-y border-linea py-4">
          <Ficha tabla={tabla} fila={null} filas={filas} alCerrar={() => cerrar('nueva')} />
        </div>
      )}

      {activas.length > 0 ? (
        <ul className="mt-5 divide-y divide-linea border-y border-linea">{activas.map(fila)}</ul>
      ) : (
        abierta !== 'nueva' && (
          <div className="mt-5">
            <Vacio titulo={`Todavía no hay ${def.titulo.toLowerCase()}`}>
              {puedeEditar && <>Parte con «{def.nueva}».</>}
            </Vacio>
          </div>
        )
      )}

      {archivadas.length > 0 && (
        <div className="mt-8">
          <Seccion titulo="Archivadas" cuenta={archivadas.length}>
            <ul className="divide-y divide-linea border-y border-linea">
              {archivadas.map((f) => (
                <li key={f.id} className="flex min-h-13 items-center gap-3 py-2">
                  <p className="min-w-0 flex-1 text-tinta-2 wrap-anywhere">{f.nombre}</p>
                  {puedeEditar && (
                    <button type="button" className="boton boton-texto" onClick={() => void restaurar(f)}>
                      Restaurar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Seccion>
        </div>
      )}
    </>
  );
}

function Muestra({ tabla, fila }: { tabla: TablaMaestra; fila: Fila }) {
  if (tabla === 'personas') return <Avatar persona={fila as unknown as Persona} grande />;
  if (fila.color) {
    return (
      <span className="grid w-5 flex-none place-items-center">
        <Punto color={fila.color} className="size-3" />
      </span>
    );
  }
  return null;
}

/** Deja en el portapapeles lo que hay que entregarle a la persona para que entre. */
async function copiarDatos(usuario: string, clave: string) {
  try {
    await navigator.clipboard.writeText(`Al día: ${location.origin}/entrar\nUsuario: ${usuario}\nClave: ${clave}`);
    avisar('Datos copiados');
  } catch {
    avisar('No se pudieron copiar los datos.', { tono: 'error' });
  }
}

/** Formulario en la misma lista para crear o corregir una fila. */
function Ficha({
  tabla,
  fila,
  filas,
  enUso = false,
  alCerrar,
}: {
  tabla: TablaMaestra;
  fila: Fila | null;
  filas: readonly Fila[];
  /** Algo la usa hoy: se archiva, no se elimina. La base igual lo impide si el uso ya no está cargado. */
  enUso?: boolean;
  alCerrar: () => void;
}) {
  const def = MAESTRAS[tabla];
  const { yo } = useAlmacen();
  const [nombre, setNombre] = useState(fila?.nombre ?? '');
  const [color, setColor] = useState(() => fila?.color ?? colorLibre(filas.map((f) => f.color ?? '')));
  const [claves, setClaves] = useState<readonly string[]>(fila?.palabras_clave ?? fila?.apodos ?? []);
  const [clavesTocadas, setClavesTocadas] = useState(fila !== null);
  const [tipo, setTipo] = useState<EstadoTarea['tipo']>(fila?.tipo ?? 'en_curso');
  const [ambito, setAmbito] = useState<Contraparte['ambito']>(fila?.ambito ?? 'interna');
  const [rol, setRol] = useState<Persona['rol']>(fila?.rol ?? 'miembro');
  const [inicial, setInicial] = useState(fila?.es_inicial ?? false);
  /** Mientras nadie lo escriba, el usuario sale del nombre. */
  const [usuarioEscrito, setUsuarioEscrito] = useState<string | null>(fila?.usuario ?? null);
  /** Sin valor mientras se conserva la clave que ya tiene. */
  const [clave, setClave] = useState<string | null>(fila?.usuario ? null : '');
  /** La persona ya quedó en el equipo y falló su cuenta: el siguiente intento no la duplica. */
  const [creada, setCreada] = useState<string | null>(null);
  const [falta, setFalta] = useState<string | null>(null);
  const [faltaUsuario, setFaltaUsuario] = useState<string | null>(null);
  const [faltaClave, setFaltaClave] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const entradaUsuario = useRef<HTMLInputElement>(null);
  const entradaClave = useRef<HTMLInputElement>(null);
  const cancelarBorrado = useRef<HTMLButtonElement>(null);

  useEffect(() => entrada.current?.focus(), []);
  useEffect(() => {
    if (confirmar) cancelarBorrado.current?.focus();
  }, [confirmar]);

  // En una contraparte nueva, el propio nombre ya sirve para reconocerla.
  const propuestas = tabla === 'contrapartes' && !clavesTocadas ? sugerirClaves(nombre) : claves;

  const tomados = tabla === 'personas' ? filas.flatMap((f) => (f.usuario && f.id !== fila?.id ? [f.usuario] : [])) : [];
  const usuario = usuarioEscrito ?? sugerirUsuario(nombre, tomados);

  /** Revisa usuario y clave. Entrega lo que hay que guardar, nada si no cambian, o false si falta algo. */
  const revisarCuenta = (): { usuario: string; clave?: string } | null | false => {
    const final = normalizarUsuario(usuario);
    // A quien ya está en el equipo se le puede corregir el nombre o el color sin crearle una cuenta.
    if (fila && !fila.usuario && !clave && usuarioEscrito === null) return null;
    const problemaUsuario = !usuarioValido(final)
      ? PROBLEMA_USUARIO
      : tomados.includes(final)
        ? 'Ese usuario ya es de otra persona. Elige otro.'
        : null;
    const problemaClave =
      clave === null || claveValida(clave)
        ? null
        : clave
          ? PROBLEMA_CLAVE
          : fila?.usuario
            ? 'Escribe la clave nueva o conserva la actual.'
            : 'Escribe una clave o usa una sugerida.';
    setFaltaUsuario(problemaUsuario);
    setFaltaClave(problemaClave);
    if (problemaUsuario) entradaUsuario.current?.focus();
    else if (problemaClave) entradaClave.current?.focus();
    if (problemaUsuario || problemaClave) return false;
    if (clave === null && final === fila?.usuario) return null;
    return { usuario: final, ...(clave ? { clave } : {}) };
  };

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault();
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    if (!limpio) {
      setFalta('Escribe un nombre.');
      entrada.current?.focus();
      return;
    }
    const cuenta = tabla === 'personas' ? revisarCuenta() : null;
    if (cuenta === false) return;
    const valores: Partial<Persona & EstadoTarea & TipoTarea & Contraparte> = { nombre: limpio };
    if (def.conColor) valores.color = color;
    if (def.claves) valores.palabras_clave = [...propuestas];
    if (tabla === 'personas') {
      valores.apodos = [...claves];
      valores.rol = rol;
    }
    if (tabla === 'estados') valores.tipo = tipo;
    if (tabla === 'contrapartes') valores.ambito = ambito;
    if (def.conInicial && inicial && !fila?.es_inicial) valores.es_inicial = true;
    const id = fila?.id ?? creada;
    if (!id) valores.orden = Math.max(0, ...filas.map((f) => f.orden)) + 10;
    setOcupada(true);
    setError(null);
    const r = await guardarMaestra(tabla, id, valores);
    if (!r.ok) {
      setOcupada(false);
      return setError(r.error);
    }
    if (cuenta) {
      const c = await guardarCuenta(r.id, cuenta.usuario, cuenta.clave);
      if (!c.ok) {
        setOcupada(false);
        if (!fila) setCreada(r.id);
        return setError(fila?.usuario ? c.error : `${limpio} está en el equipo, pero todavía sin cuenta. ${c.error}`);
      }
      avisarCuenta(limpio, cuenta);
    }
    setOcupada(false);
    alCerrar();
  };

  const avisarCuenta = (de: string, cuenta: { usuario: string; clave?: string }) => {
    const { usuario: con, clave: nueva } = cuenta;
    if (!nueva) return avisar(`${de} ahora entra como ${con}`);
    if (fila && fila.id === yo?.id) return avisar('Tu clave cambió. En tus otros equipos tendrás que entrar de nuevo.');
    avisar(fila?.usuario ? `${de} tiene una clave nueva` : `${de} ya puede entrar como ${con}`, {
      accion: { texto: 'Copiar datos', hacer: () => void copiarDatos(con, nueva) },
    });
  };

  const archivar = async () => {
    if (!fila) return;
    setOcupada(true);
    const r = await guardarMaestra(tabla, fila.id, { activo: false });
    setOcupada(false);
    if (!r.ok) return setError(r.error);
    avisar(`${fila.nombre} quedó en archivadas`, {
      accion: { texto: 'Deshacer', hacer: () => void guardarMaestra(tabla, fila.id, { activo: true }) },
    });
    alCerrar();
  };

  const eliminar = async () => {
    if (!fila) return;
    setOcupada(true);
    const r = await eliminarMaestra(tabla, fila.id);
    setOcupada(false);
    setConfirmar(false);
    if (!r.ok) return setError(r.error);
    avisar(`${fila.nombre} se eliminó`);
    alCerrar();
  };

  return (
    <form
      onSubmit={(ev) => void guardar(ev)}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          alCerrar();
        }
      }}
      noValidate
      aria-label={fila ? `Editar ${fila.nombre}` : def.nueva}
      className="flex max-w-xl flex-col gap-5"
    >
      <Campo etiqueta="Nombre" error={falta}>
        {(props) => (
          <input
            {...props}
            ref={entrada}
            className="campo"
            value={nombre}
            maxLength={def.largo}
            autoComplete="off"
            onChange={(ev) => {
              setNombre(ev.target.value);
              setFalta(null);
            }}
          />
        )}
      </Campo>

      {tabla === 'personas' && (
        <CamposDeCuenta
          nombre={nombre}
          situacion={fila?.usuario ? 'con_cuenta' : fila ? 'sin_cuenta' : 'nueva'}
          usuario={usuario}
          alCambiarUsuario={(v) => {
            setUsuarioEscrito(v);
            setFaltaUsuario(null);
          }}
          problemaUsuario={faltaUsuario}
          entradaUsuario={entradaUsuario}
          clave={clave}
          alCambiarClave={(v) => {
            setClave(v);
            setFaltaClave(null);
          }}
          problemaClave={faltaClave}
          entradaClave={entradaClave}
        />
      )}
      {tabla === 'estados' && (
        <Elegir etiqueta="Qué significa" valor={tipo} opciones={TIPOS_DE_ESTADO} alCambiar={setTipo} />
      )}
      {tabla === 'contrapartes' && (
        <Elegir etiqueta="De dónde es" valor={ambito} opciones={AMBITOS} alCambiar={setAmbito} />
      )}
      {tabla === 'personas' && (
        <Elegir
          etiqueta="Permisos"
          valor={rol}
          opciones={ROLES}
          alCambiar={setRol}
          nota={rol === 'admin' ? 'Además de anotar y ordenar, puede crear usuarios y cambiar sus claves.' : undefined}
        />
      )}
      {def.conColor && <Paleta valor={color} alCambiar={setColor} />}
      {def.claves && (
        <Claves
          etiqueta="Palabras que la identifican"
          ayuda={def.claves}
          valor={propuestas}
          alCambiar={(v) => {
            setClavesTocadas(true);
            setClaves(v);
          }}
        />
      )}
      {tabla === 'personas' && (
        <Claves
          etiqueta="También le dicen"
          ayuda="Si una tarea la nombra así, queda a su cargo."
          valor={claves}
          alCambiar={setClaves}
        />
      )}
      {def.conInicial &&
        (fila?.es_inicial ? (
          <p className="text-sm text-tinta-2">
            Las tareas nuevas parten con este valor. Para cambiarlo, edita otro y márcalo ahí.
          </p>
        ) : (
          <label className="flex min-h-10 cursor-pointer items-center gap-2.5 self-start">
            <input
              type="checkbox"
              className="size-4.5 accent-tinta"
              checked={inicial}
              onChange={(ev) => setInicial(ev.target.checked)}
            />
            Usar en las tareas nuevas
          </label>
        ))}

      {error && (
        <p role="alert" className="text-sm font-medium text-rojo-fuerte">
          {error}
        </p>
      )}

      {confirmar ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar eliminación">
          <p className="mr-1 text-sm">Esto no se puede deshacer.</p>
          <button type="button" className="boton boton-rojo" disabled={ocupada} onClick={() => void eliminar()}>
            Eliminar {def.uno}
          </button>
          <button ref={cancelarBorrado} type="button" className="boton boton-texto" onClick={() => setConfirmar(false)}>
            Conservar
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="boton boton-rojo" disabled={ocupada}>
            {ocupada ? 'Guardando…' : fila ? 'Guardar cambios' : tabla === 'personas' ? def.nueva : 'Agregar'}
          </button>
          <button type="button" className="boton boton-texto" onClick={alCerrar}>
            Cancelar
          </button>
          {fila && (
            <div className="flex gap-1 sm:ml-auto">
              <button
                type="button"
                className="boton boton-texto"
                disabled={ocupada}
                onClick={() => void archivar()}
                title={
                  tabla === 'personas'
                    ? 'Deja de poder entrar, y lo que tiene a su cargo se conserva'
                    : 'Deja de ofrecerse, y lo que ya la usa la conserva'
                }
              >
                Archivar
              </button>
              {!enUso && (
                <button type="button" className="boton boton-texto" disabled={ocupada} onClick={() => setConfirmar(true)}>
                  Eliminar
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </form>
  );
}

function Elegir<I extends string>({
  etiqueta,
  valor,
  opciones,
  alCambiar,
  nota,
}: {
  etiqueta: string;
  valor: I;
  opciones: readonly { id: I; nombre: string }[];
  alCambiar: (id: I) => void;
  nota?: ReactNode;
}) {
  return (
    <Campo etiqueta={etiqueta} ayuda={typeof nota === 'string' ? nota : undefined}>
      {(props) => (
        <select {...props} className="campo" value={valor} onChange={(ev) => alCambiar(ev.target.value as I)}>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
      )}
    </Campo>
  );
}
