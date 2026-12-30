'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { BOTON_PUERTA, CampoPuerta, ErrorPuerta, Puerta } from '@/componentes/Puerta';
import { entrarCon } from '@/lib/acceso';
import { sb } from '@/lib/supabase';

export function Entrar() {
  const router = useRouter();
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState(false);

  // Quien ya tiene la sesión abierta no necesita volver a entrar.
  useEffect(() => {
    void sb()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) router.replace('/');
      });
  }, [router]);

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!correo.trim() || !clave) return setError('Escribe tu correo y tu clave.');
    setOcupada(true);
    setError(null);
    const problema = await entrarCon(correo, clave);
    if (!problema) return router.replace('/');
    setError(problema);
    setOcupada(false);
  };

  return (
    <Puerta titulo="Entra con tu cuenta">
      <form onSubmit={(ev) => void enviar(ev)} noValidate className="mt-5 flex flex-col gap-4">
        <CampoPuerta etiqueta="Correo" tipo="email" autoComplete="username" valor={correo} alCambiar={setCorreo} />
        <CampoPuerta
          etiqueta="Clave"
          tipo="password"
          autoComplete="current-password"
          valor={clave}
          alCambiar={setClave}
        />
        {error && <ErrorPuerta>{error}</ErrorPuerta>}
        <button type="submit" className={BOTON_PUERTA} disabled={ocupada}>
          {ocupada ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="mt-5 text-sm text-pretty">
        ¿No tienes cuenta u olvidaste tu clave? Pide un link a quien administra el portal.
      </p>
    </Puerta>
  );
}
