'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { BOTON_PUERTA, CampoPuerta, ErrorPuerta, Puerta } from '@/componentes/Puerta';
import { entrarCon } from '@/lib/acceso';
import {
  CLAVE_MINIMA,
  claveValida,
  normalizarUsuario,
  PROBLEMA_CLAVE,
  PROBLEMA_USUARIO,
  sugerirUsuario,
  usuarioValido,
} from '@/lib/cuenta';
import { llamarUnirse } from '@/lib/supabase';

type Revision =
  | { fase: 'revisando' }
  | { fase: 'mala'; error: string }
  | { fase: 'buena'; codigo: string; nombre: string; tieneCuenta: boolean };

export function Unirse() {
  const router = useRouter();
  const [revision, setRevision] = useState<Revision>({ fase: 'revisando' });
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState(false);

  // El código viaja después del #, así no llega a ningún servidor ni queda en registros.
  useEffect(() => {
    let vigente = true;
    const revisar = async () => {
      const codigo = window.location.hash.slice(1).trim();
      if (!/^[0-9a-f]{64}$/.test(codigo)) {
        setRevision({ fase: 'mala', error: 'El link está incompleto. Ábrelo otra vez desde el mensaje original.' });
        return;
      }
      setRevision({ fase: 'revisando' });
      const r = await llamarUnirse({ codigo });
      if (!vigente) return;
      // A quien ya tenía cuenta no se le propone otro usuario: lo cambiaría sin darse cuenta.
      if (r.nombre && !r.tiene_cuenta) setUsuario(sugerirUsuario(r.nombre));
      setRevision(
        r.error || !r.nombre
          ? { fase: 'mala', error: r.error ?? 'No se pudo revisar la invitación.' }
          : { fase: 'buena', codigo, nombre: r.nombre, tieneCuenta: r.tiene_cuenta === true },
      );
    };
    void revisar();
    const alCambiar = () => void revisar();
    window.addEventListener('hashchange', alCambiar);
    return () => {
      vigente = false;
      window.removeEventListener('hashchange', alCambiar);
    };
  }, []);

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (revision.fase !== 'buena') return;
    if (!usuarioValido(normalizarUsuario(usuario))) return setError(`Revisa el usuario. ${PROBLEMA_USUARIO}`);
    if (!claveValida(clave)) return setError(PROBLEMA_CLAVE);
    setOcupada(true);
    setError(null);
    const r = await llamarUnirse({ codigo: revision.codigo, accion: 'entrar', usuario, clave });
    if (r.error) {
      setError(r.error);
      setOcupada(false);
      return;
    }
    // La invitación ya se usó: si la entrada automática falla, la cuenta igual quedó lista.
    router.replace((await entrarCon(usuario, clave)) ? '/entrar' : '/');
  };

  if (revision.fase === 'revisando') {
    return (
      <Puerta titulo="Revisando tu invitación…">
        <p className="mt-3" role="status">
          Toma un segundo.
        </p>
      </Puerta>
    );
  }

  if (revision.fase === 'mala') {
    return (
      <Puerta titulo="Esta invitación no se puede usar">
        <div className="mt-4 flex flex-col gap-4">
          <ErrorPuerta>{revision.error}</ErrorPuerta>
          <Link href="/entrar" className={BOTON_PUERTA}>
            Ya tengo cuenta
          </Link>
        </div>
      </Puerta>
    );
  }

  return (
    <Puerta
      titulo={
        revision.tieneCuenta ? `${revision.nombre}, elige una clave nueva` : `Hola, ${revision.nombre}. Crea tu cuenta`
      }
    >
      <form onSubmit={(ev) => void enviar(ev)} noValidate className="mt-5 flex flex-col gap-4">
        <CampoPuerta
          etiqueta="Usuario"
          tipo="text"
          autoComplete="username"
          ayuda="Con este usuario vas a entrar siempre."
          valor={usuario}
          alCambiar={setUsuario}
        />
        <CampoPuerta
          etiqueta="Clave"
          tipo="password"
          autoComplete="new-password"
          ayuda={`${CLAVE_MINIMA} caracteres o más. Que no sea tu nombre ni números seguidos.`}
          valor={clave}
          alCambiar={setClave}
        />
        {error && <ErrorPuerta>{error}</ErrorPuerta>}
        <button type="submit" className={BOTON_PUERTA} disabled={ocupada}>
          {ocupada ? 'Guardando…' : revision.tieneCuenta ? 'Guardar y entrar' : 'Crear cuenta y entrar'}
        </button>
      </form>
    </Puerta>
  );
}
