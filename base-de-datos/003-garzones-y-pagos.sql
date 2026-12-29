-- Garzones: cada uno entra a su app con la clave de garzones y su nombre. El panel asigna las mesas.
create table privado.garzones (
  id text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  nombre text not null,
  activo boolean not null default true,
  creado timestamptz not null default now()
);
create unique index on privado.garzones (lower(nombre));
create table privado.pases_garzon (huella text primary key, garzon text not null references privado.garzones (id), vence timestamptz not null);
create index on privado.pases_garzon (garzon);
alter table privado.ajustes add column clave_garzon text;
alter table privado.mesas add column garzon text references privado.garzones (id);
alter table privado.pedidos add column garzon text references privado.garzones (id);
create index on privado.pedidos (garzon);
create index on privado.mesas (garzon);

create table privado.pagos (
  id text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  mesa int not null references privado.mesas (n),
  hora timestamptz not null default now(),
  garzon text references privado.garzones (id),
  registro text not null check (registro in ('panel', 'garzon')),
  pedidos text[] not null,
  total int not null,
  porcentaje numeric(5, 2) not null check (porcentaje between 0 and 100),
  propina int not null,
  medio text not null check (medio in ('efectivo', 'debito', 'credito', 'transferencia')),
  recibido int,
  vuelto int,
  anulado boolean not null default false,
  ejemplo boolean not null default false
);
create index on privado.pagos (hora);
create index on privado.pagos (mesa);
create index on privado.pagos (garzon);
alter table privado.garzones enable row level security;
alter table privado.pases_garzon enable row level security;
alter table privado.pagos enable row level security;

-- Quién llama: 'panel', o el id del garzón. Un pase de garzón nunca sirve para las funciones del panel, que usan revisa().
create function privado.quien(p_token text) returns text language plpgsql stable set search_path = '' as $$
declare v text := encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex'); g text;
begin
  if exists (select 1 from privado.sesiones where huella = v and vence > now()) then return 'panel'; end if;
  select p.garzon into g from privado.pases_garzon p join privado.garzones z on z.id = p.garzon and z.activo where p.huella = v and p.vence > now();
  if g is null then raise exception 'sesion' using errcode = 'P0001'; end if;
  return g;
end $$;
-- El garzón solo puede tocar las mesas que le asignaron.
create function privado.revisa_mesa(p_quien text, p_mesa int) returns void language plpgsql stable set search_path = '' as $$
begin
  if p_quien <> 'panel' and not exists (select 1 from privado.mesas where n = p_mesa and garzon = p_quien) then raise exception 'ajena' using errcode = 'P0001'; end if;
end $$;

-- Entregas de cada garzón desde que empezó el turno, y cuántas mesas lleva ahora.
create function privado.reparto() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nombre', g.nombre, 'activo', g.activo, 'entregas', e.n, 'mesas', m.n) order by e.n, m.n, lower(g.nombre)), '[]')
  from privado.garzones g
  cross join lateral (select count(*) n from privado.pedidos p, privado.ajustes a where a.id = 1 and p.garzon = g.id and p.estado = 'entregado' and p.fin >= a.inicio) e
  cross join lateral (select count(*) n from privado.mesas where garzon = g.id) m
  where g.activo or e.n > 0 $$;

create function privado.mesa_json(m privado.mesas) returns jsonb language sql stable set search_path = '' as
$$ select jsonb_build_object('llama', coalesce(privado.ms(m.llama), 0), 'garzon', m.garzon, 'pedidos', privado.pedidos_de(m.n), 'eligiendo', privado.eligiendo(m.n)) $$;

create or replace function privado.estado_panel(p_carta int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('version', a.version, 'ahora', privado.ms(clock_timestamp()), 'limites', a.limites, 'carta_version', a.carta_version,
    'carta', case when a.carta_version is distinct from p_carta then a.carta end,
    'prom', (select round(extract(epoch from avg(fin - hora)) / 60) from privado.pedidos where estado = 'entregado' and hora >= a.inicio),
    'garzones', privado.reparto(), 'hay_clave', a.clave_garzon is not null,
    'mesas', (select jsonb_object_agg(m.n, privado.mesa_json(m)) from privado.mesas m))
  from privado.ajustes a where a.id = 1 $$;

create function privado.estado_garzon(p_garzon text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('version', a.version, 'ahora', privado.ms(clock_timestamp()), 'limites', a.limites, 'garzones', privado.reparto(),
    'yo', (select jsonb_build_object('id', id, 'nombre', nombre) from privado.garzones where id = p_garzon),
    'mesas', (select coalesce(jsonb_object_agg(m.n, privado.mesa_json(m)), '{}') from privado.mesas m where m.garzon = p_garzon))
  from privado.ajustes a where a.id = 1 $$;
create function privado.estado_para(p_quien text, p_carta int) returns jsonb language sql stable set search_path = '' as
$$ select case when p_quien = 'panel' then privado.estado_panel(p_carta) else privado.estado_garzon(p_quien) end $$;

------------------------------------------------------------------ app del garzón
create function public.entrar_garzon(p_clave text, p_nombre text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_token text; v_ip text := privado.ip(); v_clave text; v_nombre text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'); g text;
begin
  if (select count(*) from privado.intentos where ip = v_ip and hora > now() - interval '10 minutes') >= 10
     or (select count(*) from privado.intentos where hora > now() - interval '10 minutes') >= 200 then return jsonb_build_object('error', 'espera'); end if;
  select clave_garzon into v_clave from privado.ajustes where id = 1;
  if v_clave is null then return jsonb_build_object('error', 'sinclave'); end if;
  if char_length(v_nombre) not between 2 and 24 then return jsonb_build_object('error', 'nombre'); end if;
  if v_clave <> extensions.crypt(left(coalesce(p_clave, ''), 72), v_clave) then
    insert into privado.intentos (ip) values (v_ip);
    return jsonb_build_object('error', 'clave');
  end if;
  insert into privado.garzones (nombre) values (v_nombre) on conflict (lower(nombre)) do update set activo = true returning id into g;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into privado.pases_garzon values (encode(extensions.digest(v_token, 'sha256'), 'hex'), g, now() + interval '30 days');
  perform privado.toca();
  return jsonb_build_object('token', v_token);
end $$;

create function public.panel_garzon(p_token text, p_version bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q text := privado.quien(p_token);
begin
  if q = 'panel' then raise exception 'sesion' using errcode = 'P0001'; end if;
  if (select version from privado.ajustes where id = 1) = p_version then return jsonb_build_object('version', p_version, 'ahora', privado.ms(clock_timestamp())); end if;
  return privado.estado_garzon(q);
end $$;

create function public.cambiar_nombre(p_token text, p_nombre text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q text := privado.quien(p_token); v text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
begin
  if q = 'panel' or char_length(v) not between 2 and 24 then return jsonb_build_object('error', 'nombre'); end if;
  if exists (select 1 from privado.garzones where lower(nombre) = lower(v) and id <> q) then return jsonb_build_object('error', 'ocupado'); end if;
  update privado.garzones set nombre = v where id = q;
  perform privado.toca();
  return privado.estado_garzon(q);
end $$;

create function public.salir_garzon(p_token text) returns void language sql security definer set search_path = '' as
$$ update privado.pases_garzon set vence = now() where huella = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') $$;

------------------------------------------------------------------ panel: garzones
create function public.clave_garzones(p_token text, p_clave text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  if char_length(coalesce(p_clave, '')) not between 6 and 60 then raise exception 'datos'; end if;
  update privado.ajustes set clave_garzon = extensions.crypt(p_clave, extensions.gen_salt('bf', 10)) where id = 1;
  update privado.pases_garzon set vence = now() where vence > now();
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

create function public.sumar_garzon(p_token text, p_nombre text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
begin
  perform privado.revisa(p_token);
  if char_length(v) between 2 and 24 then
    insert into privado.garzones (nombre) values (v) on conflict (lower(nombre)) do update set activo = true;
    perform privado.toca();
  end if;
  return privado.estado_panel(p_carta);
end $$;

create function public.quitar_garzon(p_token text, p_garzon text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  update privado.garzones set activo = false where id = p_garzon;
  update privado.pases_garzon set vence = now() where garzon = p_garzon and vence > now();
  update privado.mesas set garzon = null where garzon = p_garzon;
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

create function public.asignar(p_token text, p_mesa int, p_garzon text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  update privado.mesas set garzon = (select id from privado.garzones where id = p_garzon and activo) where n = p_mesa;
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

------------------------------------------------------------------ para los dos
-- La entrega se anota a quien atiende la mesa en ese momento. Si se corrige, se descuenta.
create function public.marcar(p_token text, p_id text, p_estado text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q text := privado.quien(p_token); v_flujo text[] := array['nuevo','informada','preparando','lista','entregado']; v_marcas jsonb; v_mesa int; v_i int;
begin
  select marcas, mesa into v_marcas, v_mesa from privado.pedidos where id = p_id and not cerrada for update;
  if found then
    perform privado.revisa_mesa(q, v_mesa);
    if p_estado = 'anulado' then
      if q <> 'panel' then raise exception 'ajena' using errcode = 'P0001'; end if;
      update privado.pedidos set estado = 'anulado', fin = null, garzon = null where id = p_id;
    elsif p_estado = any (v_flujo) then
      for v_i in array_position(v_flujo, p_estado) .. 5 loop v_marcas := v_marcas - v_flujo[v_i]; end loop;
      if p_estado <> 'nuevo' then v_marcas := v_marcas || jsonb_build_object(p_estado, privado.ms(now())); end if;
      update privado.pedidos set estado = p_estado, marcas = v_marcas, fin = case when p_estado = 'entregado' then now() end,
        garzon = case when p_estado = 'entregado' then (select m.garzon from privado.mesas m where m.n = v_mesa) end where id = p_id;
    end if;
    perform privado.toca();
  end if;
  return privado.estado_para(q, p_carta);
end $$;

create function public.atendida(p_token text, p_mesa int, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q text := privado.quien(p_token);
begin
  perform privado.revisa_mesa(q, p_mesa);
  update privado.mesas set llama = null where n = p_mesa;
  perform privado.toca();
  return privado.estado_para(q, p_carta);
end $$;

-- El total sale de los pedidos guardados. Si entró algo nuevo o falta entregar, no cobra y avisa.
create function public.cobrar(p_token text, p_mesa int, p_ids text[], p_porcentaje numeric, p_medio text, p_recibido int default null, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q text := privado.quien(p_token); v_ids text[]; v_pedidos text[]; v_total int; v_propina int; v_garzon text; v_ejemplo boolean;
begin
  select array_agg(x order by x) into v_ids from unnest(p_ids) x;
  -- El mismo cobro enviado dos veces por mala señal se guarda una sola vez.
  if exists (select 1 from privado.pagos where mesa = p_mesa and pedidos = v_ids and not anulado) then return privado.estado_para(q, p_carta); end if;
  perform privado.revisa_mesa(q, p_mesa);
  select garzon into v_garzon from privado.mesas where n = p_mesa for update;
  if exists (select 1 from privado.pedidos where mesa = p_mesa and not cerrada and estado not in ('entregado', 'anulado')) then return privado.estado_para(q, p_carta) || '{"error":"falta"}'; end if;
  select array_agg(p.id order by p.id), coalesce(sum((i.value ->> 'precio')::int * (i.value ->> 'cant')::int), 0), bool_and(p.ejemplo)
    into v_pedidos, v_total, v_ejemplo
    from privado.pedidos p, jsonb_array_elements(p.items) i where p.mesa = p_mesa and not p.cerrada and p.estado = 'entregado';
  select array_agg(distinct x order by x) into v_pedidos from unnest(v_pedidos) x;
  if v_pedidos is null or v_pedidos is distinct from v_ids then return privado.estado_para(q, p_carta) || '{"error":"cambio"}'; end if;
  if p_porcentaje is null or p_porcentaje not between 0 and 100 or p_medio not in ('efectivo', 'debito', 'credito', 'transferencia') then raise exception 'datos'; end if;
  -- A la decena, porque en Chile ya no hay monedas de 1 ni de 5 pesos.
  v_propina := round(v_total * p_porcentaje / 1000) * 10;
  if p_medio = 'efectivo' and coalesce(p_recibido, 0) < v_total + v_propina then return privado.estado_para(q, p_carta) || '{"error":"monto"}'; end if;
  insert into privado.pagos (mesa, garzon, registro, pedidos, total, porcentaje, propina, medio, recibido, vuelto, ejemplo)
    values (p_mesa, coalesce(v_garzon, nullif(q, 'panel')), case when q = 'panel' then 'panel' else 'garzon' end, v_pedidos, v_total, p_porcentaje, v_propina, p_medio,
      case when p_medio = 'efectivo' then p_recibido end, case when p_medio = 'efectivo' then p_recibido - v_total - v_propina end, v_ejemplo);
  update privado.pedidos set cerrada = true where mesa = p_mesa and not cerrada;
  update privado.carros set items = '[]' where mesa = p_mesa and items <> '[]';
  update privado.mesas set llama = null, garzon = null where n = p_mesa;
  perform privado.toca();
  return privado.estado_para(q, p_carta);
end $$;

create function public.ver_pagos(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'mesa', p.mesa, 'hora', privado.ms(p.hora), 'garzon', g.nombre, 'total', p.total, 'porcentaje', p.porcentaje,
      'propina', p.propina, 'medio', p.medio, 'recibido', p.recibido, 'vuelto', p.vuelto) order by p.hora desc), '[]')
    from privado.pagos p left join privado.garzones g on g.id = p.garzon, privado.ajustes a where a.id = 1 and p.hora >= a.inicio and not p.anulado);
end $$;

-- Un cobro mal registrado se anula y la mesa vuelve con su cuenta, siempre que no la esté usando otra gente.
create function public.anular_pago(p_token text, p_id text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v privado.pagos;
begin
  perform privado.revisa(p_token);
  select * into v from privado.pagos where id = p_id and not anulado for update;
  if not found then return privado.estado_panel(p_carta); end if;
  perform 1 from privado.mesas where n = v.mesa for update;
  if exists (select 1 from privado.pedidos where mesa = v.mesa and not cerrada) then return privado.estado_panel(p_carta) || '{"error":"ocupada"}'; end if;
  update privado.pagos set anulado = true where id = p_id;
  update privado.pedidos set cerrada = false where id = any (v.pedidos);
  update privado.mesas set garzon = (select id from privado.garzones where id = v.garzon and activo) where n = v.mesa;
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

create or replace function public.liberar_mesa(p_token text, p_mesa int default null, p_carta int default null, p_ids text[] default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  update privado.carros set items = '[]' where items <> '[]' and (p_mesa is null or mesa = p_mesa);
  update privado.mesas set garzon = null where garzon is not null and (p_mesa is null or n = p_mesa);
  return public.liberar(p_token, p_mesa, p_carta, p_ids);
end $$;

create or replace function public.cargar_ejemplo(p_token text, p_mesas jsonb, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.liberar_mesa(p_token, null, p_carta);
  insert into privado.pedidos (id, mesa, hora, estado, items, fin, ejemplo)
    select 'ej-' || gen_random_uuid(), m.key::int, to_timestamp((p.value ->> 'hora')::numeric / 1000), p.value ->> 'estado', p.value -> 'items',
      case when p.value ->> 'estado' = 'entregado' then to_timestamp((p.value ->> 'fin')::numeric / 1000) end, true
    from jsonb_each(p_mesas) m, jsonb_array_elements(m.value -> 'pedidos') p;
  update privado.mesas set llama = now() where coalesce((p_mesas -> n::text ->> 'llama')::numeric, 0) > 0;
  update privado.ajustes set inicio = now() - interval '2 hours' where id = 1;
  return privado.estado_panel(p_carta);
end $$;

revoke all on all tables in schema privado from public, anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('entrar_garzon','panel_garzon','cambiar_nombre','salir_garzon','clave_garzones','sumar_garzon','quitar_garzon','asignar','marcar','atendida','cobrar','ver_pagos','anular_pago','liberar_mesa','cargar_ejemplo') loop
    execute format('revoke all on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;
