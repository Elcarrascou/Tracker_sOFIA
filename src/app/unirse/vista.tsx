'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { BOTON_PUERTA, CampoPuerta, ErrorPuerta, Puerta } from '@/componentes/Puerta';
import { entrarCon } from '@/lib/acceso';
import { llamarUnirse } from '@/lib/supabase';

type Revision =
  | { fase: 'revisando' }
  | { fase: 'mala'; error: string }
  | { fase: 'buena'; codigo: string; nombre: string; tieneCuenta: boolean };

export function Unirse() {
  const router = useRouter();
  const [revision, setRevision] = useState<Revision>({ fase: 'revisando' });
  const [correo, setCorreo] = useState('');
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
    if (!correo.trim()) return setError('Escribe tu correo.');
    if (clave.length < 8) return setError('La clave necesita al menos 8 caracteres.');
    setOcupada(true);
    setError(null);
    const r = await llamarUnirse({ codigo: revision.codigo, accion: 'entrar', correo, clave });
    if (r.error) {
      setError(r.error);
      setOcupada(false);
      return;
    }
    // La invitación ya se usó: si la entrada automática falla, la cuenta igual quedó lista.
    router.replace((await entrarCon(correo, clave)) ? '/entrar' : '/');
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
          etiqueta="Correo"
          tipo="email"
          autoComplete="username"
          ayuda="Con este correo vas a entrar siempre."
          valor={correo}
          alCambiar={setCorreo}
        />
        <CampoPuerta
          etiqueta="Clave"
          tipo="password"
          autoComplete="new-password"
          ayuda="8 caracteres o más. No repitas la de tu correo."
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
