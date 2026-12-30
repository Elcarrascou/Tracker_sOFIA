-- Cuentas con usuario y clave, creadas por quien administra el portal.
-- `usuario` solo lo escribe el servidor (funciones Edge): no entra en los permisos por columna.

alter table public.personas add column usuario text;
alter table public.personas
  add constraint personas_usuario_key unique (usuario),
  add constraint personas_usuario_formato
    check (char_length(usuario) between 2 and 30 and usuario ~ '^[a-z0-9]+([._-][a-z0-9]+)*$');
comment on column public.personas.usuario is 'Nombre con que entra al portal. Vacío si aún no tiene cuenta.';

-- Los links de invitación dejan de ofrecerse en el portal. `privado.emitir_invitacion` queda solo
-- para abrir la primera cuenta administradora o recuperarla, y se emite desde la consola SQL.
drop function public.crear_invitacion(uuid);
drop function privado.crear_invitacion(uuid);

drop function public.canjear_invitacion(text, uuid);
drop function privado.canjear_invitacion(text, uuid);

create function privado.canjear_invitacion(p_codigo text, p_cuenta_id uuid, p_usuario text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_persona uuid;
begin
  update privado.invitaciones set usada_en = now()
  where codigo_hash = encode(sha256(convert_to(p_codigo, 'UTF8')), 'hex')
    and usada_en is null and expira_en > now()
  returning persona_id into v_persona;
  if v_persona is null then
    return false;
  end if;
  update public.personas set user_id = p_cuenta_id, usuario = p_usuario where id = v_persona and activo;
  return found;
end $$;

create function public.canjear_invitacion(p_codigo text, p_cuenta_id uuid, p_usuario text) returns boolean
language sql security invoker set search_path = ''
as $$ select privado.canjear_invitacion(p_codigo, p_cuenta_id, p_usuario) $$;

-- Las funciones siguientes solo las llama la función Edge "usuarios", que ya comprobó
-- de quién es la sesión (p_solicitante). Aquí se comprueba que esa persona administre.
create function privado.administra(p_cuenta_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.personas where user_id = p_cuenta_id and activo and rol = 'admin') $$;

create function privado.revisar_cuenta(p_solicitante uuid, p_persona_id uuid, p_usuario text, p_correo text)
returns table (nombre text, cuenta_id uuid, correo_actual text, ocupado boolean, cuenta_suelta_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not privado.administra(p_solicitante) then
    raise exception 'Solo una persona administradora puede configurar cuentas.' using errcode = '42501';
  end if;
  return query
  select p.nombre, p.user_id, propia.email::text,
         exists (
           select 1 from public.personas otra
           where otra.id <> p.id and (otra.usuario = p_usuario or otra.user_id = u.id)
         ),
         case when u.id is distinct from p.user_id then u.id end
  from public.personas p
  left join auth.users propia on propia.id = p.user_id
  left join auth.users u on lower(u.email) = lower(p_correo)
  where p.id = p_persona_id;
end $$;

create function privado.vincular_cuenta(p_solicitante uuid, p_persona_id uuid, p_cuenta_id uuid, p_usuario text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not privado.administra(p_solicitante) then
    raise exception 'Solo una persona administradora puede configurar cuentas.' using errcode = '42501';
  end if;
  update public.personas set user_id = p_cuenta_id, usuario = p_usuario where id = p_persona_id;
  if not found then
    return false;
  end if;
  -- Un link pendiente permitiría cambiar la clave recién definida.
  delete from privado.invitaciones where persona_id = p_persona_id and usada_en is null;
  return true;
end $$;

create function public.revisar_cuenta(p_solicitante uuid, p_persona_id uuid, p_usuario text, p_correo text)
returns table (nombre text, cuenta_id uuid, correo_actual text, ocupado boolean, cuenta_suelta_id uuid)
language sql stable security invoker set search_path = ''
as $$ select * from privado.revisar_cuenta(p_solicitante, p_persona_id, p_usuario, p_correo) $$;

create function public.vincular_cuenta(p_solicitante uuid, p_persona_id uuid, p_cuenta_id uuid, p_usuario text)
returns boolean
language sql security invoker set search_path = ''
as $$ select privado.vincular_cuenta(p_solicitante, p_persona_id, p_cuenta_id, p_usuario) $$;

revoke execute on function
  privado.canjear_invitacion(text, uuid, text), public.canjear_invitacion(text, uuid, text),
  privado.administra(uuid),
  privado.revisar_cuenta(uuid, uuid, text, text), public.revisar_cuenta(uuid, uuid, text, text),
  privado.vincular_cuenta(uuid, uuid, uuid, text), public.vincular_cuenta(uuid, uuid, uuid, text)
from public, anon, authenticated, service_role;
grant execute on function
  privado.canjear_invitacion(text, uuid, text), public.canjear_invitacion(text, uuid, text),
  privado.revisar_cuenta(uuid, uuid, text, text), public.revisar_cuenta(uuid, uuid, text, text),
  privado.vincular_cuenta(uuid, uuid, uuid, text), public.vincular_cuenta(uuid, uuid, uuid, text)
to service_role;

-- Quien administra crea las cuentas: si se va la última persona administradora que puede entrar,
-- nadie más podría hacerlo. Por eso el reemplazo también debe tener cuenta.
create or replace function privado.cuidar_admin() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol <> 'admin' or not new.activo) then
    perform pg_advisory_xact_lock(hashtext('personas'));
    if not exists (
      select 1 from public.personas
      where id <> old.id and activo and rol = 'admin' and (old.user_id is null or user_id is not null)
    ) then
      raise exception 'Debe quedar al menos una persona que administre y tenga cuenta.' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
