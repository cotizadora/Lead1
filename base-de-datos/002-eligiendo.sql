-- Lo que cada teléfono va eligiendo, antes de pedir. Se guarda uno por teléfono y mesa, y se reemplaza entero.
create table privado.carros (
  mesa int not null references privado.mesas (n),
  equipo text not null,
  items jsonb not null default '[]',
  hora timestamptz not null default now(),
  primary key (mesa, equipo)
);
alter table privado.carros enable row level security;
revoke all on privado.carros from public, anon, authenticated;

-- Un teléfono que no da señales en 15 minutos deja de contar.
create function privado.eligiendo(p_mesa int) returns jsonb language sql stable set search_path = '' as
$$ select coalesce(jsonb_agg(jsonb_build_object('hora', privado.ms(hora), 'items', items) order by equipo), '[]')
   from privado.carros where mesa = p_mesa and items <> '[]' and hora > now() - interval '15 minutes' $$;
revoke all on function privado.eligiendo(int) from public, anon, authenticated;

create or replace function privado.estado_panel(p_carta int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('version', a.version, 'ahora', privado.ms(clock_timestamp()), 'limites', a.limites, 'carta_version', a.carta_version,
    'carta', case when a.carta_version is distinct from p_carta then a.carta end,
    'prom', (select round(extract(epoch from avg(fin - hora)) / 60) from privado.pedidos where estado = 'entregado' and hora >= a.inicio),
    'mesas', (select jsonb_object_agg(m.n, jsonb_build_object('llama', coalesce(privado.ms(m.llama), 0), 'pedidos', privado.pedidos_de(m.n), 'eligiendo', privado.eligiendo(m.n))) from privado.mesas m))
  from privado.ajustes a where a.id = 1 $$;

-- El nombre sale de la carta, nunca de lo que mande el teléfono.
create function public.elegir(p_mesa int, p_equipo text, p_items jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if p_equipo !~ '^[a-z0-9]{16,40}$' or jsonb_typeof(p_items) is distinct from 'array' or length(p_items::text) > 12000 then return; end if;
  perform 1 from privado.mesas where n = p_mesa for update;
  if not found then return; end if;
  if not exists (select 1 from privado.carros where mesa = p_mesa and equipo = p_equipo)
     and (p_items = '[]' or (select count(*) from privado.carros where mesa = p_mesa and hora > now() - interval '15 minutes') >= 12) then return; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', q.p ->> 'id', 'nombre', q.p ->> 'nombre', 'precio', (q.p ->> 'precio')::int, 'lugar', q.lugar,
      'cant', (i.value ->> 'cant')::int, 'op', left(coalesce(i.value ->> 'op', ''), 60), 'nota', left(coalesce(i.value ->> 'nota', ''), 100)) order by i.ordinality), '[]')
    into v
    from jsonb_array_elements(p_items) with ordinality i
    join (select p.value p, c.value ->> 'lugar' lugar from privado.ajustes a, jsonb_array_elements(a.carta) c, jsonb_array_elements(c.value -> 'productos') p where a.id = 1) q on q.p ->> 'id' = i.value ->> 'id'
    where i.ordinality <= 30 and i.value ->> 'cant' ~ '^([1-9]|1\d|20)$';
  insert into privado.carros (mesa, equipo, items) values (p_mesa, p_equipo, v)
    on conflict (mesa, equipo) do update set items = excluded.items, hora = now();
  perform privado.toca();
end $$;

-- Pedir y dejar de "estar eligiendo" ocurren juntos, para que el panel nunca muestre las dos cosas.
create function public.pedir_mesa(p_mesa int, p_id text, p_items jsonb, p_total int, p_equipo text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  r := public.pedir(p_mesa, p_id, p_items, p_total);
  if r ? 'pedidos' then
    update privado.carros set items = '[]' where mesa = p_mesa and equipo = p_equipo and items <> '[]';
    if found then perform privado.toca(); end if;
  end if;
  return r;
end $$;

create function public.liberar_mesa(p_token text, p_mesa int default null, p_carta int default null, p_ids text[] default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  update privado.carros set items = '[]' where items <> '[]' and (p_mesa is null or mesa = p_mesa);
  return public.liberar(p_token, p_mesa, p_carta, p_ids);
end $$;

revoke all on function public.elegir(int, text, jsonb), public.pedir_mesa(int, text, jsonb, int, text), public.liberar_mesa(text, int, int, text[]) from public, authenticated;
grant execute on function public.elegir(int, text, jsonb), public.pedir_mesa(int, text, jsonb, int, text), public.liberar_mesa(text, int, int, text[]) to anon;
