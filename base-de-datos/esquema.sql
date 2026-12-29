-- Entre Cristales. Las tablas viven en un esquema privado: la página nunca las toca directo,
-- solo llama a las funciones públicas de más abajo, que revisan cada dato.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table privado.ajustes (
  id int primary key default 1 check (id = 1),
  clave text not null,
  carta jsonb not null,
  carta_version int not null default 0,
  limites jsonb not null default '{"medio":5,"alto":10}',
  version bigint not null default 1,
  inicio timestamptz not null default now()
);
create table privado.sesiones (huella text primary key, vence timestamptz not null);
create table privado.intentos (ip text not null, hora timestamptz not null default now());
create index on privado.intentos (hora);
create table privado.mesas (n int primary key check (n between 1 and 24), llama timestamptz);
insert into privado.mesas (n) select generate_series(1, 24);
create table privado.pedidos (
  id text primary key,
  mesa int not null references privado.mesas (n),
  hora timestamptz not null default now(),
  estado text not null default 'nuevo' check (estado in ('nuevo','informada','preparando','lista','entregado','anulado')),
  items jsonb not null,
  fin timestamptz,
  marcas jsonb not null default '{}',
  cerrada boolean not null default false,
  ejemplo boolean not null default false
);
create index on privado.pedidos (mesa) where not cerrada;
create index on privado.pedidos (hora);
create table privado.fotos (id text primary key, datos text not null check (length(datos) < 400000), creada timestamptz not null default now());
alter table privado.ajustes enable row level security;
alter table privado.sesiones enable row level security;
alter table privado.intentos enable row level security;
alter table privado.mesas enable row level security;
alter table privado.pedidos enable row level security;
alter table privado.fotos enable row level security;

create function privado.ms(t timestamptz) returns bigint language sql stable set search_path = '' as
$$ select (extract(epoch from t) * 1000)::bigint $$;
create function privado.toca() returns void language sql set search_path = '' as
$$ update privado.ajustes set version = version + 1 where id = 1 $$;
create function privado.pedidos_de(p_mesa int) returns jsonb language sql stable set search_path = '' as
$$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'hora', privado.ms(hora), 'estado', estado, 'items', items, 'fin', coalesce(privado.ms(fin), 0), 'marcas', marcas) order by hora), '[]')
   from privado.pedidos where mesa = p_mesa and not cerrada $$;
create function privado.revisa(p_token text) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from privado.sesiones where huella = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and vence > now()) then
    raise exception 'sesion' using errcode = 'P0001';
  end if;
end $$;
create function privado.estado_panel(p_carta int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('version', a.version, 'ahora', privado.ms(clock_timestamp()), 'limites', a.limites, 'carta_version', a.carta_version,
    'carta', case when a.carta_version is distinct from p_carta then a.carta end,
    'prom', (select round(extract(epoch from avg(fin - hora)) / 60) from privado.pedidos where estado = 'entregado' and hora >= a.inicio),
    'mesas', (select jsonb_object_agg(m.n, jsonb_build_object('llama', coalesce(privado.ms(m.llama), 0), 'pedidos', privado.pedidos_de(m.n))) from privado.mesas m))
  from privado.ajustes a where a.id = 1 $$;
create function privado.ip() returns text language sql stable set search_path = '' as
$$ select coalesce(h ->> 'cf-connecting-ip', trim(split_part(h ->> 'x-forwarded-for', ',', 1)), '') from (select nullif(current_setting('request.headers', true), '')::json h) x $$;

------------------------------------------------------------------ cliente
create function public.ver_mesa(p_mesa int, p_carta int default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ahora', privado.ms(clock_timestamp()), 'carta_version', a.carta_version,
    'carta', case when a.carta_version is distinct from p_carta then a.carta end,
    'llama', coalesce(privado.ms(m.llama), 0), 'pedidos', privado.pedidos_de(m.n))
  from privado.ajustes a, privado.mesas m where a.id = 1 and m.n = p_mesa $$;

create function public.pedir(p_mesa int, p_id text, p_items jsonb, p_total int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_carta jsonb; i jsonb; p jsonb; v_lugar text; v_op text; v_cant int; v_items jsonb := '[]'; v_total bigint := 0;
begin
  if not exists (select 1 from privado.mesas where n = p_mesa) or p_id !~ '^[a-z0-9-]{8,60}$' or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    return jsonb_build_object('error', 'datos');
  end if;
  -- El mismo pedido enviado dos veces por mala señal se guarda una sola vez.
  if exists (select 1 from privado.pedidos where id = p_id and mesa = p_mesa) then return public.ver_mesa(p_mesa, null); end if;
  perform 1 from privado.mesas where n = p_mesa for update;
  if (select count(*) from privado.pedidos where mesa = p_mesa and not cerrada and estado not in ('entregado', 'anulado')) >= 8
     or (select count(*) from privado.pedidos where hora > now() - interval '1 minute') >= 40 then
    return jsonb_build_object('error', 'mucho');
  end if;
  select carta into v_carta from privado.ajustes where id = 1;
  for i in select value from jsonb_array_elements(p_items) loop
    select q.value, c.value ->> 'lugar' into p, v_lugar from jsonb_array_elements(v_carta) c, jsonb_array_elements(c.value -> 'productos') q where q.value ->> 'id' = i ->> 'id' limit 1;
    if p is null or not (p ->> 'hay')::boolean then return jsonb_build_object('error', 'agotado'); end if;
    v_op := left(coalesce(i ->> 'op', ''), 60);
    if jsonb_array_length(p -> 'ops') > 0 and not exists (select 1 from jsonb_array_elements(p -> 'ops') o where o.value ->> 'n' = v_op and (o.value ->> 'hay')::boolean) then
      return jsonb_build_object('error', 'agotado');
    end if;
    if coalesce(i ->> 'cant', '') !~ '^\d{1,2}$' then return jsonb_build_object('error', 'datos'); end if;
    v_cant := (i ->> 'cant')::int;
    if v_cant not between 1 and 20 then return jsonb_build_object('error', 'datos'); end if;
    -- El precio siempre sale de la carta, nunca de lo que mande el teléfono.
    v_total := v_total + v_cant * (p ->> 'precio')::bigint;
    v_items := v_items || jsonb_build_object('id', p ->> 'id', 'nombre', p ->> 'nombre', 'precio', (p ->> 'precio')::int, 'lugar', v_lugar, 'cant', v_cant, 'op', v_op, 'nota', left(coalesce(i ->> 'nota', ''), 100));
  end loop;
  if v_total is distinct from p_total then return jsonb_build_object('error', 'precio'); end if;
  insert into privado.pedidos (id, mesa, items) values (p_id, p_mesa, v_items) on conflict (id) do nothing;
  perform privado.toca();
  return public.ver_mesa(p_mesa, null);
end $$;

create function public.llamar(p_mesa int) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update privado.mesas set llama = now() where n = p_mesa and llama is null;
  if found then perform privado.toca(); end if;
  return public.ver_mesa(p_mesa, null);
end $$;

create function public.ver_foto(p_id text) returns text language sql stable security definer set search_path = '' as
$$ select datos from privado.fotos where id = p_id $$;

------------------------------------------------------------------ panel
create function public.entrar(p_clave text, p_queda boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_token text; v_ip text := privado.ip();
begin
  delete from privado.intentos where hora < now() - interval '1 day';
  delete from privado.sesiones where vence < now();
  if (select count(*) from privado.intentos where ip = v_ip and hora > now() - interval '10 minutes') >= 10
     or (select count(*) from privado.intentos where hora > now() - interval '10 minutes') >= 200 then
    return jsonb_build_object('error', 'espera');
  end if;
  if not exists (select 1 from privado.ajustes where id = 1 and clave = extensions.crypt(left(coalesce(p_clave, ''), 72), clave)) then
    insert into privado.intentos (ip) values (v_ip);
    return jsonb_build_object('error', 'clave');
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into privado.sesiones values (encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + case when p_queda then interval '90 days' else interval '1 day' end);
  return jsonb_build_object('token', v_token);
end $$;

create function public.salir(p_token text) returns void language sql security definer set search_path = '' as
$$ delete from privado.sesiones where huella = encode(extensions.digest(p_token, 'sha256'), 'hex') $$;

create function public.cambiar_clave(p_token text, p_actual text, p_nueva text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ip text := privado.ip();
begin
  perform privado.revisa(p_token);
  if (select count(*) from privado.intentos where ip = v_ip and hora > now() - interval '10 minutes') >= 10 then return jsonb_build_object('error', 'espera'); end if;
  if char_length(p_nueva) not between 8 and 60 then return jsonb_build_object('error', 'corta'); end if;
  if not exists (select 1 from privado.ajustes where id = 1 and clave = extensions.crypt(left(p_actual, 72), clave)) then
    insert into privado.intentos (ip) values (v_ip);
    return jsonb_build_object('error', 'clave');
  end if;
  update privado.ajustes set clave = extensions.crypt(p_nueva, extensions.gen_salt('bf', 10)) where id = 1;
  delete from privado.sesiones where huella <> encode(extensions.digest(p_token, 'sha256'), 'hex');
  return jsonb_build_object('ok', true);
end $$;

-- Si nada cambió desde la versión que ya tiene el panel, responde casi vacío.
create function public.panel(p_token text, p_version bigint default null, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  if (select version from privado.ajustes where id = 1) = p_version then return jsonb_build_object('version', p_version, 'ahora', privado.ms(clock_timestamp())); end if;
  return privado.estado_panel(p_carta);
end $$;

create function public.poner_estado(p_token text, p_id text, p_estado text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_flujo text[] := array['nuevo','informada','preparando','lista','entregado']; v_marcas jsonb; v_i int;
begin
  perform privado.revisa(p_token);
  if p_estado = 'anulado' then
    update privado.pedidos set estado = 'anulado', fin = null where id = p_id and not cerrada;
  elsif p_estado = any (v_flujo) then
    select marcas into v_marcas from privado.pedidos where id = p_id and not cerrada for update;
    if found then
      for v_i in array_position(v_flujo, p_estado) .. 5 loop v_marcas := v_marcas - v_flujo[v_i]; end loop;
      if p_estado <> 'nuevo' then v_marcas := v_marcas || jsonb_build_object(p_estado, privado.ms(now())); end if;
      update privado.pedidos set estado = p_estado, marcas = v_marcas, fin = case when p_estado = 'entregado' then now() end where id = p_id;
    end if;
  end if;
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

create function public.atender(p_token text, p_mesa int, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  update privado.mesas set llama = null where n = p_mesa;
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

-- Liberar o reiniciar no borra las ventas: quedan guardadas como cerradas. Los ejemplos sí se borran.
-- p_ids son los pedidos que el panel tenía a la vista: uno que entró recién no se cierra sin que lo vean.
create function public.liberar(p_token text, p_mesa int default null, p_carta int default null, p_ids text[] default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  delete from privado.pedidos where ejemplo and (p_mesa is null or mesa = p_mesa) and (p_ids is null or id = any (p_ids));
  update privado.pedidos set cerrada = true where not cerrada and (p_mesa is null or mesa = p_mesa) and (p_ids is null or id = any (p_ids));
  update privado.mesas set llama = null where llama is not null and (p_mesa is null or n = p_mesa);
  if p_mesa is null then update privado.ajustes set inicio = now() where id = 1; end if;
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

create function public.cargar_ejemplo(p_token text, p_mesas jsonb, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.liberar(p_token, null, p_carta);
  insert into privado.pedidos (id, mesa, hora, estado, items, fin, ejemplo)
    select 'ej-' || gen_random_uuid(), m.key::int, to_timestamp((p.value ->> 'hora')::numeric / 1000), p.value ->> 'estado', p.value -> 'items',
      case when p.value ->> 'estado' = 'entregado' then to_timestamp((p.value ->> 'fin')::numeric / 1000) end, true
    from jsonb_each(p_mesas) m, jsonb_array_elements(m.value -> 'pedidos') p;
  update privado.mesas set llama = now() where coalesce((p_mesas -> n::text ->> 'llama')::numeric, 0) > 0;
  update privado.ajustes set inicio = now() - interval '2 hours' where id = 1;
  return privado.estado_panel(p_carta);
end $$;

-- Si otro equipo cambió la carta mientras tanto, avisa para volver a aplicar el cambio sobre la nueva.
create function public.guardar_carta(p_token text, p_base int, p_carta jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  perform privado.revisa(p_token);
  select carta_version into v from privado.ajustes where id = 1 for update;
  if v is distinct from p_base then return privado.estado_panel(null) || '{"error":"cambio"}'; end if;
  if jsonb_typeof(p_carta) is distinct from 'array' or length(p_carta::text) > 300000 then return jsonb_build_object('error', 'datos'); end if;
  update privado.ajustes set carta = p_carta, carta_version = v + 1 where id = 1;
  delete from privado.fotos f where f.creada < now() - interval '1 hour' and position('"' || f.id || '"' in p_carta::text) = 0;
  perform privado.toca();
  return privado.estado_panel(v + 1);
end $$;

create function public.guardar_foto(p_token text, p_id text, p_datos text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  if p_id !~ '^[a-z0-9-]{4,60}$' or p_datos !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then raise exception 'datos'; end if;
  insert into privado.fotos (id, datos) values (p_id, p_datos) on conflict (id) do nothing;
end $$;

create function public.guardar_limites(p_token text, p_medio int, p_alto int, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  if p_medio between 1 and 60 and p_alto between 1 and 61 and p_medio < p_alto then
    update privado.ajustes set limites = jsonb_build_object('medio', p_medio, 'alto', p_alto) where id = 1;
    perform privado.toca();
  end if;
  return privado.estado_panel(p_carta);
end $$;

revoke all on all tables in schema privado from public, anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('ver_mesa','pedir','llamar','ver_foto','entrar','salir','cambiar_clave','panel','poner_estado','atender','liberar','cargar_ejemplo','guardar_carta','guardar_foto','guardar_limites') loop
    execute format('revoke all on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;
