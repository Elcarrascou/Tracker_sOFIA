-- Comprueba permisos y reglas de la base. Todo ocurre en una transacción que se deshace.
-- Uso: npm run db:pruebas   (con la base local levantada)
\set ON_ERROR_STOP on
\set QUIET on
begin;

create function pg_temp.falla(p_sql text, p_texto text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_texto || '%' then return; end if;
    raise exception 'Error distinto al esperado (%): %', p_texto, sqlerrm;
  end;
  raise exception 'Debió fallar con "%": %', p_texto, p_sql;
end $$;
create function pg_temp.ok(p_cond boolean, p_que text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FALLA: %', p_que; end if;
  raise notice 'ok  %', p_que;
end $$;
grant execute on all functions in schema pg_temp to public;

-- Base sin tareas: las que haya en local vuelven al deshacer la transacción.
delete from public.tareas;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@prueba.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'miembro@prueba.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'ajeno@prueba.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'inactivo@prueba.test');
delete from public.personas where user_id is null and nombre like 'Prueba %';
insert into public.personas (id, nombre, rol, user_id, activo) values
  ('00000000-0000-0000-0000-00000000aaaa', 'Prueba admin', 'admin', '00000000-0000-0000-0000-0000000000a1', true),
  ('00000000-0000-0000-0000-00000000bbbb', 'Prueba miembro', 'miembro', '00000000-0000-0000-0000-0000000000b1', true),
  ('00000000-0000-0000-0000-00000000dddd', 'Prueba inactivo', 'admin', '00000000-0000-0000-0000-0000000000d1', false);
update public.personas set rol = 'miembro' where nombre not like 'Prueba %';
insert into public.proyectos (id, nombre) values
  ('00000000-0000-0000-0000-000000000001', 'Prueba proyecto uno'),
  ('00000000-0000-0000-0000-000000000002', 'Prueba proyecto dos');

-- Visitante sin sesión
set local role anon;
select pg_temp.falla('select * from public.tareas', 'permission denied');
select pg_temp.falla('select * from public.tareas_vigentes', 'permission denied');
select pg_temp.falla('select * from public.personas', 'permission denied');
select pg_temp.falla('select * from public.revisar_invitacion(''x'')', 'permission denied');
select pg_temp.falla('select public.canjear_invitacion(''x'', gen_random_uuid(), ''x'')', 'permission denied');
select pg_temp.falla('select * from public.revisar_cuenta(gen_random_uuid(), gen_random_uuid(), ''x'', ''x'')', 'permission denied');
select pg_temp.falla('select public.vincular_cuenta(gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), ''x'')', 'permission denied');
select pg_temp.falla('select * from privado.invitaciones', 'permission denied');
select pg_temp.ok(true, 'sin sesión no se lee ni se ejecuta nada');

-- Con sesión, pero fuera del equipo o desactivado
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true) is null as _ \gset
select pg_temp.ok((select count(*) from public.personas) = 0 and (select count(*) from public.estados) = 0
  and (select count(*) from public.proyectos) = 0, 'alguien ajeno al equipo no ve nada');
select pg_temp.falla('insert into public.tareas (titulo) values (''x'')', 'row-level security');
select pg_temp.falla('insert into public.proyectos (nombre) values (''x'')', 'row-level security');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true) is null as _ \gset
select pg_temp.ok((select count(*) from public.personas) = 0, 'alguien desactivado pierde el acceso');

-- Miembro
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) is null as _ \gset
insert into public.tareas (id, titulo, proyecto_id, creada_por) values
  ('00000000-0000-0000-0000-0000000000f1', '  Conseguir la firma  ', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000aaaa');
insert into public.tareas (id, titulo, padre_id) values
  ('00000000-0000-0000-0000-0000000000f2', 'Subtarea uno', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000000f3', 'Subtarea dos', '00000000-0000-0000-0000-0000000000f1');
select pg_temp.ok((select titulo = 'Conseguir la firma' and creada_por = '00000000-0000-0000-0000-00000000bbbb'
  and estado_id = (select id from public.estados where es_inicial)
  and prioridad_id = (select id from public.prioridades where es_inicial)
  and tipo_id = (select id from public.tipos where es_inicial) and completada_en is null
  from public.tareas where id = '00000000-0000-0000-0000-0000000000f1'), 'solo con el texto basta, y el autor no se puede falsear');
select pg_temp.ok((select count(*) from public.tareas where padre_id = '00000000-0000-0000-0000-0000000000f1'
  and proyecto_id = '00000000-0000-0000-0000-000000000001') = 2, 'la subtarea hereda el proyecto');
select pg_temp.falla('insert into public.tareas (titulo, padre_id) values (''x'', ''00000000-0000-0000-0000-0000000000f2'')', 'no puede tener subtareas');

update public.tareas set proyecto_id = '00000000-0000-0000-0000-000000000002' where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.ok((select count(*) from public.tareas where proyecto_id = '00000000-0000-0000-0000-000000000002') = 3, 'mover la tarea mueve sus subtareas');
select pg_temp.ok((select count(*) from public.actividad where campo = 'proyecto' and tarea_id::text like '00000000-0000-0000-0000-0000000000f%') = 1
  and (select valor_anterior || '>' || valor_nuevo from public.actividad where campo = 'proyecto' and tarea_id::text like '00000000-0000-0000-0000-0000000000f%') = 'Prueba proyecto uno>Prueba proyecto dos', 'el cambio queda registrado una vez');

update public.tareas set estado_id = (select id from public.estados where tipo = 'terminada' limit 1) where id = '00000000-0000-0000-0000-0000000000f2';
select pg_temp.ok((select completada_en is not null from public.tareas where id = '00000000-0000-0000-0000-0000000000f2'), 'terminar pone fecha de término');
update public.tareas set estado_id = (select id from public.estados where es_inicial) where id = '00000000-0000-0000-0000-0000000000f2';
select pg_temp.ok((select completada_en is null from public.tareas where id = '00000000-0000-0000-0000-0000000000f2'), 'reabrir la quita');

update public.tareas set eliminada_en = '2026-01-01 10:00:00.123+00' where id = '00000000-0000-0000-0000-0000000000f3';
update public.tareas set eliminada_en = clock_timestamp() where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.ok((select count(*) from public.tareas_vigentes) = 0, 'eliminar saca la tarea y sus subtareas');
update public.tareas set eliminada_en = null where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.ok((select count(*) from public.tareas_vigentes) = 2, 'restaurar recupera solo lo eliminado junto');
select pg_temp.falla('delete from public.tareas', 'permission denied');

insert into public.comentarios (id, tarea_id, autor_id, texto) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000bbbb', 'Hola');
select pg_temp.falla('insert into public.comentarios (tarea_id, autor_id, texto) values (''00000000-0000-0000-0000-0000000000f1'', ''00000000-0000-0000-0000-00000000aaaa'', ''x'')', 'row-level security');
select pg_temp.ok((select comentarios from public.tareas_vigentes where id = '00000000-0000-0000-0000-0000000000f1') = 1, 'se comenta solo a nombre propio');

update public.personas set rol = 'admin' where id = '00000000-0000-0000-0000-00000000bbbb';
select pg_temp.ok((select rol from public.personas where id = '00000000-0000-0000-0000-00000000bbbb') = 'miembro', 'un miembro no se vuelve administrador');
select pg_temp.falla('update public.personas set user_id = null', 'permission denied');
select pg_temp.falla('update public.personas set usuario = ''otro''', 'permission denied');
select pg_temp.falla('select * from public.revisar_cuenta(''00000000-0000-0000-0000-0000000000a1'', ''00000000-0000-0000-0000-00000000aaaa'', ''x'', ''x'')', 'permission denied');
select pg_temp.falla('select public.vincular_cuenta(''00000000-0000-0000-0000-0000000000a1'', ''00000000-0000-0000-0000-00000000aaaa'', ''00000000-0000-0000-0000-0000000000b1'', ''x'')', 'permission denied');
select pg_temp.falla('select privado.emitir_invitacion(''00000000-0000-0000-0000-00000000aaaa'', null)', 'permission denied');
select pg_temp.falla('select * from public.revisar_invitacion(''x'')', 'permission denied');
select pg_temp.falla('insert into public.actividad (tarea_id, campo) values (''00000000-0000-0000-0000-0000000000f1'', ''x'')', 'permission denied');
insert into public.categorias (nombre) values ('Prueba agrupación nueva');
select pg_temp.ok(true, 'un miembro crea agrupaciones, pero no toca equipo, cuentas ni historial');

-- Mantenedores
update public.estados set es_inicial = true where nombre = 'En curso';
select pg_temp.ok((select string_agg(nombre, ',') from public.estados where es_inicial) = 'En curso', 'hay un solo estado inicial');
select pg_temp.falla('update public.estados set es_inicial = false where nombre = ''En curso''', 'valor inicial');
select pg_temp.falla('delete from public.prioridades where es_inicial', 'valor inicial');
select pg_temp.falla('update public.estados set activo = false where tipo = ''terminada''', 'al menos un estado');
update public.tareas set estado_id = (select id from public.estados where nombre = 'En espera') where id = '00000000-0000-0000-0000-0000000000f2';
update public.estados set tipo = 'terminada' where nombre = 'En espera';
select pg_temp.ok((select completada_en is not null from public.tareas where id = '00000000-0000-0000-0000-0000000000f2'), 'cambiar el tipo de un estado recalcula sus tareas');
select pg_temp.falla('delete from public.proyectos where id = ''00000000-0000-0000-0000-000000000002''', 'foreign key');

-- Administradora
select pg_temp.ok((select count(*) from public.comentarios) = 1, 'todo el equipo lee los comentarios');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true) is null as _ \gset
update public.comentarios set texto = 'cambiado';
select pg_temp.ok((select texto from public.comentarios) = 'Hola', 'nadie edita comentarios ajenos');
select pg_temp.falla('update public.personas set rol = ''miembro'' where id = ''00000000-0000-0000-0000-00000000aaaa''', 'al menos una persona que administre');
insert into public.personas (id, nombre, rol) values ('00000000-0000-0000-0000-00000000eeee', 'Prueba nueva', 'admin');
select pg_temp.falla('update public.personas set rol = ''miembro'' where id = ''00000000-0000-0000-0000-00000000aaaa''', 'tenga cuenta');
select pg_temp.ok(true, 'no se puede dejar el portal sin alguien que administre y pueda entrar');
select pg_temp.falla('update public.personas set usuario = ''otro''', 'permission denied');
select pg_temp.falla('insert into public.personas (nombre, usuario) values (''Prueba x'', ''otro'')', 'permission denied');
select pg_temp.ok(true, 'ni quien administra escribe usuarios directo en la tabla');
update public.personas set rol = 'miembro' where id = '00000000-0000-0000-0000-00000000eeee';
reset role;
select privado.emitir_invitacion('00000000-0000-0000-0000-00000000eeee', null) as viejo \gset
select privado.emitir_invitacion('00000000-0000-0000-0000-00000000eeee', null) as codigo \gset

-- Funciones Edge
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true) is null as _ \gset
select pg_temp.ok((select count(*) from public.revisar_invitacion(:'viejo')) = 0, 'una invitación nueva anula la anterior');
select pg_temp.ok((select nombre = 'Prueba nueva' and not correo_ocupado from public.revisar_invitacion(:'codigo', 'AJENO@prueba.test')), 'la invitación reconoce a su persona');
select pg_temp.ok((select correo_ocupado from public.revisar_invitacion(:'codigo', 'miembro@prueba.test')), 'detecta un correo que ya usa otra persona');
select pg_temp.ok(public.canjear_invitacion(:'codigo', '00000000-0000-0000-0000-0000000000c1', 'nueva'), 'la invitación se canjea');
select pg_temp.ok(not public.canjear_invitacion(:'codigo', '00000000-0000-0000-0000-0000000000c1', 'nueva'), 'y no sirve dos veces');
select pg_temp.falla('select * from public.revisar_cuenta(''00000000-0000-0000-0000-0000000000b1'', ''00000000-0000-0000-0000-00000000bbbb'', ''x'', ''x'')', 'administradora');
select pg_temp.falla('select * from public.revisar_cuenta(''00000000-0000-0000-0000-0000000000d1'', ''00000000-0000-0000-0000-00000000bbbb'', ''x'', ''x'')', 'administradora');
select pg_temp.falla('select public.vincular_cuenta(''00000000-0000-0000-0000-0000000000b1'', ''00000000-0000-0000-0000-00000000bbbb'', ''00000000-0000-0000-0000-0000000000b1'', ''x'')', 'administradora');
select pg_temp.ok(true, 'solo quien administra, y sigue activo, configura cuentas');
select pg_temp.ok((select ocupado from public.revisar_cuenta('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000bbbb', 'nueva', 'nadie@prueba.test')), 'detecta un usuario tomado');
select pg_temp.falla('select public.vincular_cuenta(''00000000-0000-0000-0000-0000000000a1'', ''00000000-0000-0000-0000-00000000bbbb'', ''00000000-0000-0000-0000-0000000000b1'', ''Con Espacio'')', 'personas_usuario_formato');
select pg_temp.ok(public.vincular_cuenta('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000bbbb', '00000000-0000-0000-0000-0000000000b1', 'miembro.uno'), 'quien administra define el usuario');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true) is null as _ \gset
select pg_temp.ok((select count(*) from public.tareas) > 0, 'quien canjea entra al equipo');

rollback;
\echo 'Todas las comprobaciones pasaron.'
