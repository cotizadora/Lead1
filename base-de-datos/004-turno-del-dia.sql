-- El administrador abre el turno y aparece un QR. Quien lo escanea queda autorizado hasta las 8:00 de la mañana siguiente (hora de Santiago).
-- Reemplaza a la clave fija de garzones: la columna clave_garzon queda sin uso.
alter table privado.ajustes add column turno_codigo text, add column turno_inicio timestamptz, add column turno_vence timestamptz;

-- 8 signos sin 0, 1, I ni O, que se confunden al escribirlos.
create function privado.codigo_nuevo() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', get_byte(b, i) % 32 + 1, 1), '') from (select extensions.gen_random_bytes(8) b offset 0) x, generate_series(0, 7) i $$;

-- Desde cuándo se cuentan entregas y pagos: el turno, o el último reinicio de mesas si fue después.
create function privado.desde() returns timestamptz language sql stable set search_path = '' as
$$ select greatest(inicio, coalesce(turno_inicio, inicio)) from privado.ajustes where id = 1 $$;

create or replace function privado.reparto() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nombre', g.nombre, 'activo', g.activo, 'entregas', e.n, 'mesas', m.n) order by e.n, m.n, lower(g.nombre)), '[]')
  from privado.garzones g
  cross join lateral (select count(*) n from privado.pedidos p where p.garzon = g.id and p.estado = 'entregado' and p.fin >= (select privado.desde())) e
  cross join lateral (select count(*) n from privado.mesas where garzon = g.id) m
  where g.activo or e.n > 0 $$;

create or replace function privado.estado_panel(p_carta int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('version', a.version, 'ahora', privado.ms(clock_timestamp()), 'limites', a.limites, 'carta_version', a.carta_version,
    'carta', case when a.carta_version is distinct from p_carta then a.carta end,
    'prom', (select round(extract(epoch from avg(fin - hora)) / 60) from privado.pedidos where estado = 'entregado' and hora >= a.inicio),
    'garzones', privado.reparto(), 'turno', case when a.turno_vence > now() then jsonb_build_object('codigo', a.turno_codigo, 'vence', privado.ms(a.turno_vence)) end,
    'mesas', (select jsonb_object_agg(m.n, privado.mesa_json(m)) from privado.mesas m))
  from privado.ajustes a where a.id = 1 $$;

-- Abre el turno del día. Si ya está abierto solo cambia el QR, y quienes ya entraron siguen trabajando.
-- Vence a las 8:00; si falta menos de tres horas para eso, a las 8:00 del día siguiente.
create function public.abrir_turno(p_token text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_vence timestamptz := (date_trunc('day', now() at time zone 'America/Santiago') + interval '8 hours') at time zone 'America/Santiago';
begin
  perform privado.revisa(p_token);
  perform 1 from privado.ajustes where id = 1 for update;
  if (select turno_vence > now() from privado.ajustes where id = 1) then
    update privado.ajustes set turno_codigo = privado.codigo_nuevo() where id = 1;
  else
    if v_vence < now() + interval '3 hours' then v_vence := ((v_vence at time zone 'America/Santiago') + interval '1 day') at time zone 'America/Santiago'; end if;
    update privado.ajustes set turno_codigo = privado.codigo_nuevo(), turno_vence = v_vence, turno_inicio = least(now(), v_vence - interval '24 hours') where id = 1;
    update privado.pases_garzon set vence = now() where vence > now();
    update privado.garzones set activo = false where activo;
    update privado.mesas set garzon = null where garzon is not null;
  end if;
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

create or replace function public.entrar_garzon(p_clave text, p_nombre text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_token text; v_ip text := privado.ip(); v_codigo text; v_vence timestamptz; v_nombre text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'); g text;
begin
  if (select count(*) from privado.intentos where ip = v_ip and hora > now() - interval '10 minutes') >= 10
     or (select count(*) from privado.intentos where hora > now() - interval '10 minutes') >= 200 then return jsonb_build_object('error', 'espera'); end if;
  select turno_codigo, turno_vence into v_codigo, v_vence from privado.ajustes where id = 1 and turno_vence > now();
  if v_codigo is null then return jsonb_build_object('error', 'sinturno'); end if;
  if char_length(v_nombre) not between 2 and 24 then return jsonb_build_object('error', 'nombre'); end if;
  if v_codigo <> regexp_replace(upper(left(coalesce(p_clave, ''), 40)), '[^0-9A-Z]', '', 'g') then
    insert into privado.intentos (ip) values (v_ip);
    return jsonb_build_object('error', 'codigo');
  end if;
  insert into privado.garzones (nombre) values (v_nombre) on conflict (lower(nombre)) do update set activo = true returning id into g;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into privado.pases_garzon values (encode(extensions.digest(v_token, 'sha256'), 'hex'), g, v_vence);
  perform privado.toca();
  return jsonb_build_object('token', v_token);
end $$;

-- Al sacar a alguien cambia el QR, para que no vuelva a entrar con el mismo.
create or replace function public.quitar_garzon(p_token text, p_garzon text, p_carta int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  update privado.garzones set activo = false where id = p_garzon;
  update privado.pases_garzon set vence = now() where garzon = p_garzon and vence > now();
  update privado.mesas set garzon = null where garzon = p_garzon;
  update privado.ajustes set turno_codigo = privado.codigo_nuevo() where id = 1 and turno_vence > now();
  perform privado.toca();
  return privado.estado_panel(p_carta);
end $$;

create or replace function public.ver_pagos(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.revisa(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'mesa', p.mesa, 'hora', privado.ms(p.hora), 'garzon', g.nombre, 'total', p.total, 'porcentaje', p.porcentaje,
      'propina', p.propina, 'medio', p.medio, 'recibido', p.recibido, 'vuelto', p.vuelto) order by p.hora desc), '[]')
    from privado.pagos p left join privado.garzones g on g.id = p.garzon where p.hora >= privado.desde() and not p.anulado);
end $$;

revoke all on all functions in schema privado from public, anon, authenticated;
revoke all on function public.clave_garzones(text, text, int) from public, anon, authenticated;
revoke all on function public.abrir_turno(text, int), public.entrar_garzon(text, text), public.quitar_garzon(text, text, int), public.ver_pagos(text) from public, authenticated;
grant execute on function public.abrir_turno(text, int), public.entrar_garzon(text, text), public.quitar_garzon(text, text, int), public.ver_pagos(text) to anon;
