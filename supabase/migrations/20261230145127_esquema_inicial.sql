-- Al día: esquema inicial.
-- public  = lo que usa el portal, siempre con RLS.
-- privado = funciones de permisos, disparadores e invitaciones; la API no lo expone.

create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, service_role;

-- Nada queda abierto por omisión a visitantes sin sesión.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

-- ---------------------------------------------------------------- maestras

create table public.personas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  apodos text[] not null default '{}',
  color text not null default '#6c6c6c' check (color ~ '^#[0-9a-f]{6}$'),
  rol text not null default 'miembro' check (rol in ('admin', 'miembro')),
  user_id uuid unique references auth.users (id) on delete set null,
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index personas_nombre_idx on public.personas (lower(btrim(nombre)));

create table public.estados (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 40),
  color text not null default '#6c6c6c' check (color ~ '^#[0-9a-f]{6}$'),
  tipo text not null default 'en_curso' check (tipo in ('pendiente', 'en_curso', 'bloqueada', 'terminada')),
  es_inicial boolean not null default false,
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint estados_inicial_valido check (not es_inicial or (activo and tipo <> 'terminada'))
);
create unique index estados_nombre_idx on public.estados (lower(btrim(nombre)));
create unique index estados_un_inicial_idx on public.estados (es_inicial) where es_inicial;

create table public.prioridades (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 40),
  color text not null default '#6c6c6c' check (color ~ '^#[0-9a-f]{6}$'),
  palabras_clave text[] not null default '{}',
  es_inicial boolean not null default false,
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint prioridades_inicial_valida check (not es_inicial or activo)
);
comment on column public.prioridades.orden is 'Menor es más urgente.';
create unique index prioridades_nombre_idx on public.prioridades (lower(btrim(nombre)));
create unique index prioridades_una_inicial_idx on public.prioridades (es_inicial) where es_inicial;

create table public.tipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 40),
  color text not null default '#6c6c6c' check (color ~ '^#[0-9a-f]{6}$'),
  palabras_clave text[] not null default '{}',
  es_inicial boolean not null default false,
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint tipos_inicial_valido check (not es_inicial or activo)
);
create unique index tipos_nombre_idx on public.tipos (lower(btrim(nombre)));
create unique index tipos_un_inicial_idx on public.tipos (es_inicial) where es_inicial;

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  color text not null default '#6c6c6c' check (color ~ '^#[0-9a-f]{6}$'),
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index categorias_nombre_idx on public.categorias (lower(btrim(nombre)));

create table public.contrapartes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  ambito text not null default 'interna' check (ambito in ('interna', 'externa')),
  palabras_clave text[] not null default '{}',
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index contrapartes_nombre_idx on public.contrapartes (lower(btrim(nombre)));

-- ---------------------------------------------------------------- trabajo

create table public.proyectos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 120),
  descripcion text not null default '' check (length(descripcion) <= 4000),
  categoria_id uuid references public.categorias (id) on delete restrict,
  lider_id uuid references public.personas (id) on delete restrict,
  palabras_clave text[] not null default '{}',
  fecha_inicio date,
  fecha_fin date,
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint proyectos_fechas_validas check (fecha_inicio is null or fecha_fin is null or fecha_inicio <= fecha_fin)
);
create unique index proyectos_nombre_idx on public.proyectos (lower(btrim(nombre)));
create index proyectos_categoria_idx on public.proyectos (categoria_id);
create index proyectos_lider_idx on public.proyectos (lider_id);

create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(btrim(titulo)) between 1 and 500),
  detalle text not null default '' check (length(detalle) <= 10000),
  proyecto_id uuid references public.proyectos (id) on delete restrict,
  padre_id uuid references public.tareas (id) on delete cascade,
  responsable_id uuid references public.personas (id) on delete restrict,
  creada_por uuid references public.personas (id) on delete restrict,
  estado_id uuid not null references public.estados (id) on delete restrict,
  prioridad_id uuid not null references public.prioridades (id) on delete restrict,
  tipo_id uuid not null references public.tipos (id) on delete restrict,
  contraparte_id uuid references public.contrapartes (id) on delete restrict,
  fecha_inicio date,
  fecha_limite date,
  clasificacion_auto boolean not null default false,
  completada_en timestamptz,
  eliminada_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint tareas_fechas_validas check (fecha_inicio is null or fecha_limite is null or fecha_inicio <= fecha_limite),
  constraint tareas_no_es_su_padre check (padre_id is distinct from id)
);
comment on column public.tareas.proyecto_id is 'Nulo = por clasificar.';
comment on column public.tareas.clasificacion_auto is 'Verdadero si el proyecto lo propuso el clasificador y nadie lo ha corregido.';
create index tareas_proyecto_idx on public.tareas (proyecto_id);
create index tareas_padre_idx on public.tareas (padre_id);
create index tareas_responsable_idx on public.tareas (responsable_id);
create index tareas_creada_por_idx on public.tareas (creada_por);
create index tareas_estado_idx on public.tareas (estado_id);
create index tareas_prioridad_idx on public.tareas (prioridad_id);
create index tareas_tipo_idx on public.tareas (tipo_id);
create index tareas_contraparte_idx on public.tareas (contraparte_id);
create index tareas_vivas_idx on public.tareas (completada_en, id) where eliminada_en is null;

create table public.comentarios (
  id uuid primary key default gen_random_uuid(),
  tarea_id uuid not null references public.tareas (id) on delete cascade,
  autor_id uuid not null references public.personas (id) on delete restrict,
  texto text not null check (length(btrim(texto)) between 1 and 4000),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index comentarios_tarea_idx on public.comentarios (tarea_id, creado_en);
create index comentarios_autor_idx on public.comentarios (autor_id);

create table public.actividad (
  id bigint generated always as identity primary key,
  tarea_id uuid not null references public.tareas (id) on delete cascade,
  persona_id uuid references public.personas (id) on delete restrict,
  campo text not null,
  valor_anterior text,
  valor_nuevo text,
  creado_en timestamptz not null default now()
);
create index actividad_tarea_idx on public.actividad (tarea_id, creado_en);
create index actividad_persona_idx on public.actividad (persona_id);

create table privado.invitaciones (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid not null references public.personas (id) on delete cascade,
  codigo_hash text not null unique,
  creada_por uuid references public.personas (id) on delete set null,
  expira_en timestamptz not null default now() + interval '7 days',
  usada_en timestamptz,
  creado_en timestamptz not null default now()
);
create index invitaciones_persona_idx on privado.invitaciones (persona_id);
create index invitaciones_creada_por_idx on privado.invitaciones (creada_por);

-- ---------------------------------------------------------------- permisos

create function privado.persona_actual() returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.personas where user_id = (select auth.uid()) and activo $$;

create function privado.es_miembro() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.personas where user_id = (select auth.uid()) and activo) $$;

create function privado.es_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.personas where user_id = (select auth.uid()) and activo and rol = 'admin') $$;

-- ---------------------------------------------------------------- disparadores

create function privado.marcar_actualizacion() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.actualizado_en := now();
  new.creado_en := old.creado_en;
  return new;
end $$;

-- Una sola fila inicial por maestra: al marcar una se desmarca la anterior.
create function privado.cuidar_inicial() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.es_inicial then
      raise exception 'No se puede eliminar el valor inicial. Marca otro como inicial primero.' using errcode = 'P0001';
    end if;
    return old;
  end if;
  if new.es_inicial and (tg_op = 'INSERT' or not old.es_inicial) then
    execute format('update public.%I set es_inicial = false where es_inicial and id <> $1', tg_table_name) using new.id;
  elsif tg_op = 'UPDATE' and old.es_inicial and pg_trigger_depth() = 1 and not (new.es_inicial and new.activo) then
    raise exception 'Este es el valor inicial de las tareas nuevas. Marca otro como inicial primero.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create function privado.cuidar_estado_terminado() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.tipo = 'terminada' and old.activo
     and (tg_op = 'DELETE' or new.tipo <> 'terminada' or not new.activo) then
    perform pg_advisory_xact_lock(hashtext('estados'));
    if not exists (select 1 from public.estados where id <> old.id and activo and tipo = 'terminada') then
      raise exception 'Debe quedar al menos un estado de tipo terminada.' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Si un estado cambia de tipo, sus tareas recalculan la fecha de término.
create function privado.recalcular_terminadas() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.tareas set estado_id = new.id where estado_id = new.id;
  return null;
end $$;

create function privado.cuidar_admin() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol <> 'admin' or not new.activo) then
    perform pg_advisory_xact_lock(hashtext('personas'));
    if not exists (select 1 from public.personas where id <> old.id and activo and rol = 'admin') then
      raise exception 'Debe quedar al menos una persona administradora.' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create function privado.preparar_tarea() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_padre public.tareas;
  v_tipo text;
begin
  new.titulo := btrim(new.titulo);

  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null then
      new.creada_por := privado.persona_actual();
      new.creado_en := now();
    end if;
    new.estado_id := coalesce(new.estado_id, (select id from public.estados where es_inicial));
    new.prioridad_id := coalesce(new.prioridad_id, (select id from public.prioridades where es_inicial));
    new.tipo_id := coalesce(new.tipo_id, (select id from public.tipos where es_inicial));
  else
    new.creada_por := old.creada_por;
    new.creado_en := old.creado_en;
  end if;
  new.actualizado_en := now();

  if new.padre_id is not null then
    select * into v_padre from public.tareas where id = new.padre_id;
    if v_padre.padre_id is not null then
      raise exception 'Una subtarea no puede tener subtareas.' using errcode = 'P0001';
    end if;
    if tg_op = 'UPDATE' and old.padre_id is null
       and exists (select 1 from public.tareas where padre_id = new.id) then
      raise exception 'Esta tarea ya tiene subtareas, no puede pasar a ser subtarea.' using errcode = 'P0001';
    end if;
    new.proyecto_id := v_padre.proyecto_id;
  end if;

  if new.proyecto_id is null then
    new.clasificacion_auto := false;
  end if;

  select tipo into v_tipo from public.estados where id = new.estado_id;
  if v_tipo = 'terminada' then
    new.completada_en := coalesce(case when tg_op = 'UPDATE' then old.completada_en end, now());
  else
    new.completada_en := null;
  end if;
  return new;
end $$;

create function privado.registrar_tarea() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_persona uuid := privado.persona_actual();
begin
  if tg_op = 'INSERT' then
    insert into public.actividad (tarea_id, persona_id, campo, valor_nuevo)
    values (new.id, coalesce(v_persona, new.creada_por), 'creada', new.titulo);
    return null;
  end if;

  -- Las subtareas siguen al proyecto y a la papelera de su tarea.
  if new.padre_id is null then
    if new.proyecto_id is distinct from old.proyecto_id then
      update public.tareas set proyecto_id = new.proyecto_id where padre_id = new.id;
    end if;
    if old.eliminada_en is null and new.eliminada_en is not null then
      update public.tareas set eliminada_en = new.eliminada_en where padre_id = new.id and eliminada_en is null;
    elsif old.eliminada_en is not null and new.eliminada_en is null then
      update public.tareas set eliminada_en = null where padre_id = new.id and eliminada_en = old.eliminada_en;
    end if;
  end if;

  -- Los cambios en cascada no son acciones de una persona: no se registran.
  if pg_trigger_depth() > 1 then
    return null;
  end if;

  insert into public.actividad (tarea_id, persona_id, campo, valor_anterior, valor_nuevo)
  select new.id, v_persona, c.campo, c.anterior, c.nuevo
  from (
    select 'titulo' as campo, old.titulo as anterior, new.titulo as nuevo
    where old.titulo is distinct from new.titulo
    union all
    select 'detalle', null, null where old.detalle is distinct from new.detalle
    union all
    select 'proyecto', (select nombre from public.proyectos where id = old.proyecto_id),
                       (select nombre from public.proyectos where id = new.proyecto_id)
    where old.proyecto_id is distinct from new.proyecto_id
    union all
    select 'responsable', (select nombre from public.personas where id = old.responsable_id),
                          (select nombre from public.personas where id = new.responsable_id)
    where old.responsable_id is distinct from new.responsable_id
    union all
    select 'estado', (select nombre from public.estados where id = old.estado_id),
                     (select nombre from public.estados where id = new.estado_id)
    where old.estado_id is distinct from new.estado_id
    union all
    select 'prioridad', (select nombre from public.prioridades where id = old.prioridad_id),
                        (select nombre from public.prioridades where id = new.prioridad_id)
    where old.prioridad_id is distinct from new.prioridad_id
    union all
    select 'tipo', (select nombre from public.tipos where id = old.tipo_id),
                   (select nombre from public.tipos where id = new.tipo_id)
    where old.tipo_id is distinct from new.tipo_id
    union all
    select 'contraparte', (select nombre from public.contrapartes where id = old.contraparte_id),
                          (select nombre from public.contrapartes where id = new.contraparte_id)
    where old.contraparte_id is distinct from new.contraparte_id
    union all
    select 'fecha_inicio', old.fecha_inicio::text, new.fecha_inicio::text
    where old.fecha_inicio is distinct from new.fecha_inicio
    union all
    select 'fecha_limite', old.fecha_limite::text, new.fecha_limite::text
    where old.fecha_limite is distinct from new.fecha_limite
    union all
    select case when new.eliminada_en is null then 'restaurada' else 'eliminada' end, null, null
    where (old.eliminada_en is null) <> (new.eliminada_en is null)
  ) c;
  return null;
end $$;

create function privado.preparar_comentario() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.actualizado_en := now();
  new.creado_en := old.creado_en;
  new.tarea_id := old.tarea_id;
  new.autor_id := old.autor_id;
  return new;
end $$;

create trigger personas_actualizacion before update on public.personas for each row execute function privado.marcar_actualizacion();
create trigger estados_actualizacion before update on public.estados for each row execute function privado.marcar_actualizacion();
create trigger prioridades_actualizacion before update on public.prioridades for each row execute function privado.marcar_actualizacion();
create trigger tipos_actualizacion before update on public.tipos for each row execute function privado.marcar_actualizacion();
create trigger categorias_actualizacion before update on public.categorias for each row execute function privado.marcar_actualizacion();
create trigger contrapartes_actualizacion before update on public.contrapartes for each row execute function privado.marcar_actualizacion();
create trigger proyectos_actualizacion before update on public.proyectos for each row execute function privado.marcar_actualizacion();
create trigger comentarios_actualizacion before update on public.comentarios for each row execute function privado.preparar_comentario();

create trigger personas_admin before update or delete on public.personas for each row execute function privado.cuidar_admin();
create trigger estados_inicial before insert or update or delete on public.estados for each row execute function privado.cuidar_inicial();
create trigger prioridades_inicial before insert or update or delete on public.prioridades for each row execute function privado.cuidar_inicial();
create trigger tipos_inicial before insert or update or delete on public.tipos for each row execute function privado.cuidar_inicial();
create trigger estados_terminado before update or delete on public.estados for each row execute function privado.cuidar_estado_terminado();
create trigger estados_recalcular after update of tipo on public.estados for each row when (old.tipo is distinct from new.tipo) execute function privado.recalcular_terminadas();

create trigger tareas_preparar before insert or update on public.tareas for each row execute function privado.preparar_tarea();
create trigger tareas_registrar after insert or update on public.tareas for each row execute function privado.registrar_tarea();

-- ---------------------------------------------------------------- invitaciones

create function privado.emitir_invitacion(p_persona_id uuid, p_creada_por uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not exists (select 1 from public.personas where id = p_persona_id and activo) then
    raise exception 'Esa persona no está activa en el equipo.' using errcode = 'P0001';
  end if;
  delete from privado.invitaciones where persona_id = p_persona_id and usada_en is null;
  insert into privado.invitaciones (persona_id, codigo_hash, creada_por)
  values (p_persona_id, encode(sha256(convert_to(v_codigo, 'UTF8')), 'hex'), p_creada_por);
  return v_codigo;
end $$;

create function privado.crear_invitacion(p_persona_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not privado.es_admin() then
    raise exception 'Solo una persona administradora puede invitar.' using errcode = '42501';
  end if;
  return privado.emitir_invitacion(p_persona_id, privado.persona_actual());
end $$;

create function public.crear_invitacion(p_persona_id uuid) returns text
language sql security invoker set search_path = ''
as $$ select privado.crear_invitacion(p_persona_id) $$;
revoke execute on function public.crear_invitacion(uuid) from public, anon;
grant execute on function public.crear_invitacion(uuid) to authenticated;

-- Las dos funciones siguientes solo las llama la función Edge "unirse".
create function privado.revisar_invitacion(p_codigo text, p_correo text)
returns table (persona_id uuid, nombre text, usuario_id uuid, correo_usuario_id uuid, correo_ocupado boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.nombre, p.user_id, u.id,
         exists (select 1 from public.personas otra where otra.user_id = u.id and otra.id <> p.id)
  from privado.invitaciones i
  join public.personas p on p.id = i.persona_id and p.activo
  left join auth.users u on p_correo is not null and lower(u.email) = lower(btrim(p_correo))
  where i.codigo_hash = encode(sha256(convert_to(p_codigo, 'UTF8')), 'hex')
    and i.usada_en is null and i.expira_en > now()
$$;

create function privado.canjear_invitacion(p_codigo text, p_usuario_id uuid) returns boolean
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
  update public.personas set user_id = p_usuario_id where id = v_persona and activo;
  return found;
end $$;

create function public.revisar_invitacion(p_codigo text, p_correo text default null)
returns table (persona_id uuid, nombre text, usuario_id uuid, correo_usuario_id uuid, correo_ocupado boolean)
language sql stable security invoker set search_path = ''
as $$ select * from privado.revisar_invitacion(p_codigo, p_correo) $$;

create function public.canjear_invitacion(p_codigo text, p_usuario_id uuid) returns boolean
language sql security invoker set search_path = ''
as $$ select privado.canjear_invitacion(p_codigo, p_usuario_id) $$;

revoke execute on function public.revisar_invitacion(text, text), public.canjear_invitacion(text, uuid) from public, anon, authenticated;
grant execute on function public.revisar_invitacion(text, text), public.canjear_invitacion(text, uuid) to service_role;

-- ---------------------------------------------------------------- vistas de carga

-- Lo que el portal carga al abrir: todo lo pendiente y lo terminado en los últimos 90 días,
-- sin el detalle (se pide al abrir la tarea). Las subtareas viajan mientras su tarea siga viva.
create view public.tareas_vigentes with (security_invoker = true) as
select t.id, t.titulo, t.proyecto_id, t.padre_id, t.responsable_id, t.creada_por,
       t.estado_id, t.prioridad_id, t.tipo_id, t.contraparte_id, t.fecha_inicio, t.fecha_limite,
       t.clasificacion_auto, t.completada_en, t.creado_en, t.actualizado_en,
       t.detalle <> '' as tiene_detalle,
       (select count(*)::integer from public.comentarios c where c.tarea_id = t.id) as comentarios
from public.tareas t
left join public.tareas p on p.id = t.padre_id
where t.eliminada_en is null
  and p.eliminada_en is null
  and (t.completada_en is null
       or t.completada_en > now() - interval '90 days'
       or (p.id is not null and (p.completada_en is null or p.completada_en > now() - interval '90 days')));

-- Lo terminado antes de esa ventana solo se cuenta, para que el avance de cada proyecto siga siendo correcto.
create view public.terminadas_antiguas with (security_invoker = true) as
select proyecto_id, count(*)::integer as total
from public.tareas
where completada_en <= now() - interval '90 days' and eliminada_en is null and padre_id is null
group by proyecto_id;

-- ---------------------------------------------------------------- RLS

alter table public.personas enable row level security;
alter table public.estados enable row level security;
alter table public.prioridades enable row level security;
alter table public.tipos enable row level security;
alter table public.categorias enable row level security;
alter table public.contrapartes enable row level security;
alter table public.proyectos enable row level security;
alter table public.tareas enable row level security;
alter table public.comentarios enable row level security;
alter table public.actividad enable row level security;
alter table privado.invitaciones enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all tables in schema privado from public, anon, authenticated;

-- Postgres deja ejecutar toda función nueva a cualquiera: se cierra todo y se abre lo justo.
revoke execute on all functions in schema privado from public, anon, authenticated, service_role;
grant execute on function privado.persona_actual(), privado.es_miembro(), privado.es_admin(), privado.crear_invitacion(uuid) to authenticated;
grant execute on function privado.revisar_invitacion(text, text), privado.canjear_invitacion(text, uuid) to service_role;

grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.estados, public.prioridades, public.tipos, public.categorias, public.contrapartes, public.proyectos to authenticated;
grant insert (id, nombre, apodos, color, rol, orden, activo), update (nombre, apodos, color, rol, orden, activo), delete on public.personas to authenticated;
grant insert, update on public.tareas to authenticated;
grant insert, update, delete on public.comentarios to authenticated;

create policy personas_ver on public.personas for select to authenticated using ((select privado.es_miembro()));
create policy personas_crear on public.personas for insert to authenticated with check ((select privado.es_admin()));
create policy personas_editar on public.personas for update to authenticated using ((select privado.es_admin())) with check ((select privado.es_admin()));
create policy personas_borrar on public.personas for delete to authenticated using ((select privado.es_admin()));

do $$
declare t text;
begin
  foreach t in array array['estados', 'prioridades', 'tipos', 'categorias', 'contrapartes', 'proyectos'] loop
    execute format('create policy %1$s_ver on public.%1$I for select to authenticated using ((select privado.es_miembro()))', t);
    execute format('create policy %1$s_crear on public.%1$I for insert to authenticated with check ((select privado.es_miembro()))', t);
    execute format('create policy %1$s_editar on public.%1$I for update to authenticated using ((select privado.es_miembro())) with check ((select privado.es_miembro()))', t);
    execute format('create policy %1$s_borrar on public.%1$I for delete to authenticated using ((select privado.es_miembro()))', t);
  end loop;
end $$;

create policy tareas_ver on public.tareas for select to authenticated using ((select privado.es_miembro()));
create policy tareas_crear on public.tareas for insert to authenticated with check ((select privado.es_miembro()));
create policy tareas_editar on public.tareas for update to authenticated using ((select privado.es_miembro())) with check ((select privado.es_miembro()));

create policy comentarios_ver on public.comentarios for select to authenticated using ((select privado.es_miembro()));
create policy comentarios_crear on public.comentarios for insert to authenticated with check (autor_id = (select privado.persona_actual()));
create policy comentarios_editar on public.comentarios for update to authenticated using (autor_id = (select privado.persona_actual())) with check (autor_id = (select privado.persona_actual()));
create policy comentarios_borrar on public.comentarios for delete to authenticated using (autor_id = (select privado.persona_actual()));

create policy actividad_ver on public.actividad for select to authenticated using ((select privado.es_miembro()));

-- ---------------------------------------------------------------- tiempo real

alter publication supabase_realtime add table
  public.personas, public.estados, public.prioridades, public.tipos, public.categorias,
  public.contrapartes, public.proyectos, public.tareas, public.comentarios;

-- ---------------------------------------------------------------- valores de partida

insert into public.estados (nombre, color, tipo, es_inicial, orden) values
  ('Pendiente', '#6c6c6c', 'pendiente', true, 1),
  ('En curso', '#00818f', 'en_curso', false, 2),
  ('En espera', '#b45f06', 'bloqueada', false, 3),
  ('Lista', '#008c67', 'terminada', false, 4);

insert into public.prioridades (nombre, color, palabras_clave, es_inicial, orden) values
  ('Urgente', '#da291c', '{urgente,"lo antes posible",asap,"para ayer"}', false, 1),
  ('Normal', '#6c6c6c', '{}', true, 2),
  ('Baja', '#8a8a8a', '{"cuando se pueda","sin apuro"}', false, 3);

insert into public.tipos (nombre, color, palabras_clave, es_inicial, orden) values
  ('Tarea', '#6c6c6c', '{}', true, 1),
  ('Necesidad', '#00818f', '{necesidad,requerimiento,levantamiento,brief}', false, 2),
  ('Contingencia', '#b3261e', '{contingencia,falla,caída,incidente,"no funciona","no carga"}', false, 3);
