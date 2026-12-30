'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Campo } from '@/componentes/Campos';
import { CLAVE_MAXIMA, CLAVE_MINIMA, claveFacil, normalizarUsuario, sugerirClave } from '@/lib/cuenta';

const ANOTAR = `${CLAVE_MINIMA} caracteres o más. Anótala ahora: después se puede cambiar, pero no volver a ver.`;

/** Con qué entra una persona al portal. */
export function CamposDeCuenta({
  nombre,
  situacion,
  usuario,
  alCambiarUsuario,
  problemaUsuario,
  entradaUsuario,
  clave,
  alCambiarClave,
  problemaClave,
  entradaClave,
}: {
  nombre: string;
  /** 'nueva': se está creando; 'sin_cuenta': ya está en el equipo pero no puede entrar. */
  situacion: 'nueva' | 'sin_cuenta' | 'con_cuenta';
  usuario: string;
  alCambiarUsuario: (usuario: string) => void;
  problemaUsuario: string | null;
  entradaUsuario: RefObject<HTMLInputElement | null>;
  /** Sin valor mientras se conserva la clave que ya tiene. */
  clave: string | null;
  alCambiarClave: (clave: string | null) => void;
  problemaClave: string | null;
  entradaClave: RefObject<HTMLInputElement | null>;
}) {
  // Quien la define tiene que poder leerla para entregarla.
  const [visible, setVisible] = useState(true);
  const cambiar = useRef<HTMLButtonElement>(null);
  const final = normalizarUsuario(usuario);
  const facil = clave !== null && claveFacil(clave, usuario, nombre);

  return (
    <>
      <Campo
        etiqueta="Usuario"
        ayuda={
          final && final !== usuario
            ? `Queda como «${final}». Da igual si lo escribe con mayúsculas o tildes.`
            : 'Con esto entra. Da igual si lo escribe con mayúsculas o tildes.'
        }
        error={problemaUsuario}
      >
        {(props) => (
          <input
            {...props}
            ref={entradaUsuario}
            className="campo"
            value={usuario}
            maxLength={40}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            onChange={(ev) => alCambiarUsuario(ev.target.value)}
          />
        )}
      </Campo>

      {clave === null ? (
        <button
          ref={cambiar}
          type="button"
          className="boton boton-suave self-start"
          onClick={() => {
            flushSync(() => alCambiarClave(''));
            entradaClave.current?.focus();
          }}
        >
          Cambiar clave
        </button>
      ) : (
        <div>
          <Campo
            etiqueta={situacion === 'con_cuenta' ? 'Clave nueva' : 'Clave'}
            ayuda={situacion === 'sin_cuenta' && !clave ? 'Todavía no puede entrar. Ponle una clave para crearle la cuenta.' : ANOTAR}
            error={problemaClave}
          >
            {(props) => (
              <div className="flex gap-2">
                <input
                  {...props}
                  ref={entradaClave}
                  type={visible ? 'text' : 'password'}
                  className="campo min-w-0 flex-1"
                  value={clave}
                  maxLength={CLAVE_MAXIMA}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="new-password"
                  spellCheck={false}
                  onChange={(ev) => alCambiarClave(ev.target.value)}
                />
                <button type="button" className="icono" onClick={() => setVisible(!visible)}>
                  {visible ? <EyeOff aria-hidden className="size-4.5" /> : <Eye aria-hidden className="size-4.5" />}
                  <span className="sr-only">{visible ? 'Ocultar clave' : 'Mostrar clave'}</span>
                </button>
                <button
                  type="button"
                  className="boton boton-suave"
                  onClick={() => {
                    flushSync(() => {
                      alCambiarClave(sugerirClave());
                      setVisible(true);
                    });
                    entradaClave.current?.focus();
                  }}
                >
                  Sugerir una
                </button>
              </div>
            )}
          </Campo>
          <p role="status" className={facil ? 'mt-2 text-sm text-pretty text-tinta-2' : undefined}>
            {facil && 'Esta clave es fácil de adivinar, y al portal se llega desde cualquier parte de internet. Conviene una más difícil.'}
          </p>
          {situacion === 'con_cuenta' && (
            <button
              type="button"
              className="boton boton-texto mt-1 -ml-3"
              onClick={() => {
                flushSync(() => alCambiarClave(null));
                cambiar.current?.focus();
              }}
            >
              Conservar la actual
            </button>
          )}
        </div>
      )}
    </>
  );
}
