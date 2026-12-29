'use strict';
/* Garzones, reparto de entregas y pagos. Lo usan el panel (admin/) y la app del garzón (garzon/).
   Lo que puede hacer cada uno lo decide la base de datos según su pase, no esta página. */
const GARZON = ROL === 'garzon';
const MEDIOS = { efectivo: 'Efectivo', debito: 'Débito', credito: 'Crédito', transferencia: 'Transferencia' };
const activos = d => (d.garzones || []).filter(g => g.activo);
const nombreDe = (d, id) => (d.garzones || []).find(g => g.id === id)?.nombre || '';
const cuantas = (n, una, varias) => n === 1 ? '1 ' + una : n + ' ' + varias;

/* ---------- barras de reparto ----------
   Porcentaje de las entregas del turno. Arriba queda quien lleva menos, contando las mesas que atiende ahora. */
function conPorcentaje(d) {
  const l = d.garzones || [], total = l.reduce((s, g) => s + g.entregas, 0);
  return { total, lista: l.map(g => ({ ...g, pct: total ? Math.round(g.entregas * 100 / total) : 0 })).sort((a, b) => (a.entregas + a.mesas) - (b.entregas + b.mesas) || a.entregas - b.entregas || a.nombre.localeCompare(b.nombre)) };
}
function barra(g, extra = '') {
  return `<span class="bn">${esc(g.nombre)}${extra}</span><b>${g.pct}%</b><span class="riel"><i style="width:${g.pct}%"></i></span><small>${cuantas(g.entregas, 'entrega', 'entregas')}${g.mesas ? ', ' + cuantas(g.mesas, 'mesa ahora', 'mesas ahora') : ''}</small>`;
}
/* En la ventana de la mesa: quién la atiende, o a quién dársela con un toque. */
function vAsignar(d, n, m) {
  if (GARZON || !activos(d).length) return '';
  if (m.garzon && !ui.asigna) return `<div class="atiende"><span>Atiende <b>${esc(nombreDe(d, m.garzon))}</b></span><button class="lnk" data-a="asignar">Cambiar</button></div>`;
  const l = conPorcentaje(d).lista.filter(g => g.activo), carga = g => g.entregas + g.mesas, menos = carga(l[0]) < carga(l[l.length - 1]);
  return `<section class="asigna"><h3>¿Quién atiende esta mesa?</h3>${l.map((g, i) => `<button class="gb" data-a="asigna" data-x="${n}|${g.id}" aria-pressed="${g.id === m.garzon}">${barra(g, i || !menos ? '' : '<em>Lleva menos</em>')}</button>`).join('')}${m.garzon ? '<button class="lnk" data-a="asignar">Dejar como está</button>' : ''}</section>`;
}
function vReparto(d) {
  const { total, lista } = conPorcentaje(d);
  if (!lista.length) return '<p class="vacia">Todavía no hay garzones.</p>';
  return `<div class="ed"><p>${total ? `Van ${cuantas(total, 'entrega', 'entregas')} en este turno.` : 'Todavía no hay entregas en este turno.'}</p><div class="reparto">${lista.map(g => `<div class="gb ${g.id === d.yo?.id ? 'yo' : ''}">${barra(g, g.id === d.yo?.id ? '<em>Tú</em>' : '')}</div>`).join('')}</div></div>`;
}

/* ---------- pestaña Garzones del panel ---------- */
const enlaceGarzon = () => /^(localhost|127\.)/.test(location.hostname) ? PUBLICA + 'garzon/' : new URL(RAIZ + 'garzon/', location.href.split(/[?#]/)[0]).href;
function vGarzones(d) {
  if (!d.hayClave) return `<div class="ed aj"><section><h2>Primero crea la clave de los garzones</h2><p>Es una sola para todos y distinta a la del panel. Con ella y su nombre, cada garzón entra a su propia app.</p><button class="btn ancho" data-a="clavegarzon">Crear la clave</button></section></div>`;
  const q = qrcode(0, 'M'); q.addData(enlaceGarzon()); q.make();
  const { lista, total } = conPorcentaje(d), l = lista.filter(g => g.activo);
  return `<div class="ed aj"><section><h2>En turno: ${l.length}</h2>${l.length ? `<p>${total ? 'Porcentaje de las entregas de este turno. Arriba, quien lleva menos.' : 'Todavía no hay entregas en este turno.'}</p><div class="reparto">${l.map(g => `<div class="gb">${barra(g)}<button class="lnk" data-a="quitagarzon" data-x="${g.id}">${ui.seguro === 'g' + g.id ? 'Toca otra vez para confirmar' : 'Sacar del turno'}</button></div>`).join('')}</div>` : '<p>Nadie todavía. Aparecen solos cuando entran a su app.</p>'}</section>
  <section><h2>La app del garzón</h2><p>Cada garzón escanea este código con su teléfono, escribe su nombre y la clave de garzones.</p><div class="qrg">${q.createSvgTag({ cellSize: 4, margin: 12, scalable: true })}</div><p class="enlace">${esc(enlaceGarzon())}</p></section>
  <section class="pila"><button class="btn sec ancho" data-a="nuevogarzon">Agregar a alguien sin teléfono</button><button class="btn sec ancho" data-a="clavegarzon">Cambiar la clave de garzones</button></section></div>`;
}

/* ---------- pestaña Pagos del panel ---------- */
let trayendoPagos = false;
async function traerPagos(v) {
  if (trayendoPagos) return; trayendoPagos = true;
  try { ui.pagos = await rpc('ver_pagos', { p_token: pase() }); ui.pagosV = v; } catch (e) { await pausa(2000); }
  trayendoPagos = false; pintar();
}
function vPagos(d) {
  if (ui.pagosV !== d.version) traerPagos(d.version);
  const l = ui.pagos; if (!l) return '<p class="vacia">Cargando los pagos…</p>';
  if (!l.length) return '<p class="vacia">Todavía no hay pagos en este turno.</p>';
  const s = (x, c) => x.reduce((a, p) => a + p[c], 0), fila = (t, v, c = '') => `<div class="fp ${c}"><span>${t}</span><b>${pesos(v)}</b></div>`;
  const por = [...new Set(l.map(p => p.garzon || 'Sin garzón'))].map(g => [g, s(l.filter(p => (p.garzon || 'Sin garzón') === g), 'propina')]).sort((a, b) => b[1] - a[1]);
  return `<div class="ed aj"><section>${fila('Ventas', s(l, 'total'), 'gr')}${Object.entries(MEDIOS).map(([k, t]) => [t, l.filter(p => p.medio === k)]).filter(x => x[1].length).map(([t, x]) => fila(t + ', con propina', s(x, 'total') + s(x, 'propina'))).join('')}</section>
  <section>${fila('Propinas', s(l, 'propina'), 'gr')}${por.map(([g, v]) => fila(esc(g), v)).join('')}</section>
  <section><h2>Detalle</h2>${l.map(p => `<div class="pagado"><p><b>Mesa ${p.mesa}</b><span>${reloj(p.hora)}</span></p><p><span>${MEDIOS[p.medio]}${p.garzon ? ', ' + esc(p.garzon) : ''}</span><b>${pesos(p.total + p.propina)}</b></p><small>Cuenta ${pesos(p.total)}, ${p.propina ? `propina ${String(+p.porcentaje).replace('.', ',')}% ${pesos(p.propina)}` : 'sin propina'}${p.medio === 'efectivo' ? `. Pagó con ${pesos(p.recibido)}, vuelto ${pesos(p.vuelto)}` : ''}</small><button class="lnk" data-a="anulapago" data-x="${p.id}">${ui.seguro === 'p' + p.id ? 'Toca otra vez para anular el pago' : 'Anular este pago'}</button></div>`).join('')}</section></div>`;
}

/* ---------- cobrar ---------- */
const numero = t => parseInt(String(t).replace(/\D/g, ''), 10) || 0;
function calculo(d) {
  const f = ui.pago, m = d.mesas[f.mesa], ped = m ? m.pedidos.filter(p => p.estado === 'entregado') : [];
  const total = ped.reduce((s, p) => s + suma(p.items), 0), pct = f.otro ? Math.min(100, parseFloat(String(f.pct).replace(',', '.')) || 0) : f.pct;
  const propina = Math.round(total * pct / 1000) * 10, pagar = total + propina, da = numero(f.recibido);
  return { ids: ped.map(p => p.id), total, pct, propina, pagar, da, vuelto: da - pagar, listo: !!f.medio && (f.medio !== 'efectivo' || da >= pagar) };
}
/* Montos con que suele pagarse: justo, o redondeado al billete que sigue. */
const billetes = v => [...new Set([v, ...[1000, 5000, 10000, 20000].map(b => Math.ceil(v / b) * b)])].sort((a, b) => a - b).slice(0, 4);
Object.assign(HOJAS, {
  pago(d) {
    const f = ui.pago, m = d.mesas[f.mesa], c = calculo(d);
    const pie = b => `<footer class="mpie"><button class="btn sec" data-a="mesa" data-x="${f.mesa}">Volver</button>${b}</footer>`;
    if (!m || !c.total || pendientes(m).length) return `<header class="mcab"><h2>Mesa ${f.mesa}</h2></header><div class="mcu"><p class="vacia">${m && pendientes(m).length ? 'Entró otro pedido. Entrégalo antes de cobrar.' : 'Esta mesa ya no tiene cuenta por cobrar.'}</p></div>` + (m ? pie('') : '<footer class="mpie"><button class="btn sec" data-a="cerrar">Volver a las mesas</button></footer>');
    const op = (x, t, v) => `<button data-a="propina" data-x="${x}" aria-pressed="${x === 'otro' ? !!f.otro : !f.otro && f.pct === +x}"><span>${t}</span><b>${v}</b></button>`;
    return `<header class="mcab"><h2>Cobrar mesa ${f.mesa}</h2></header><div class="mcu cobro"><div class="fp"><span>Cuenta</span><b>${pesos(c.total)}</b></div>
    <h3>Propina</h3><div class="opc">${op(10, 'Agrega el 10%', pesos(Math.round(c.total / 100) * 10))}${op(0, 'Sin propina', '')}${op('otro', 'Otro porcentaje', '')}</div>
    ${f.otro ? `<label class="et" for="pg-p">¿Qué porcentaje dieron?</label><div class="fila2"><input class="campo corto" id="pg-p" data-pago="pct" inputmode="decimal" maxlength="5" autocomplete="off" value="${esc(f.pct)}"><b>%</b><b data-p="pp">${pesos(c.propina)}</b></div>` : ''}
    <div class="fp gr"><span>Total a pagar</span><b data-p="tp">${pesos(c.pagar)}</b></div>
    <h3>¿Cómo pagaron?</h3><div class="opc dos">${Object.entries(MEDIOS).map(([k, t]) => `<button data-a="medio" data-x="${k}" aria-pressed="${f.medio === k}"><span>${t}</span></button>`).join('')}</div>
    ${f.medio === 'efectivo' ? `<label class="et" for="pg-r">¿Con cuánto pagaron?</label><input class="campo" id="pg-r" data-pago="recibido" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="$" value="${esc(f.recibido)}"><div class="fp gr vuelto" data-p="vu">${!c.da ? '<span>Vuelto</span><b>$0</b>' : c.vuelto < 0 ? `<span>Faltan</span><b>${pesos(-c.vuelto)}</b>` : `<span>Dar de vuelto</span><b>${pesos(c.vuelto)}</b>`}</div><div class="opc dos" data-p="bi">${billetes(c.pagar).map((b, i) => `<button data-a="billete" data-x="${b}" aria-pressed="${c.da === b}"><span>${i || b !== c.pagar ? pesos(b) : 'Justo, ' + pesos(b)}</span></button>`).join('')}</div>` : ''}</div>
    <div class="fijo" data-p="pie">${pie(`<button class="btn" data-a="confirmapago" ${c.listo && !ui.pagando ? '' : 'disabled'}>${ui.pagando ? 'Guardando…' : 'Ya pagaron'}</button>`)}</div>`;
  },
  clavegarzon(d) {
    return tit(d.hayClave ? 'Cambiar la clave de garzones' : 'Crear la clave de garzones') + `<form data-f="clavegarzon" novalidate><label class="et" for="cg">Clave (6 letras o números como mínimo)</label><input class="campo" id="cg" name="clave" maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false"><p class="nota">${d.hayClave ? 'Todos los garzones tendrán que entrar de nuevo con la clave nueva.' : 'No uses la misma del panel. Anótala para dársela a los garzones.'}</p><button class="btn ancho">Guardar la clave</button></form>`;
  },
  nuevogarzon() { return tit('Agregar garzón') + '<form data-f="nuevogarzon" novalidate><label class="et" for="ng">Nombre</label><input class="campo" id="ng" name="nombre" maxlength="24" autocomplete="off"><p class="nota">Podrás asignarle mesas. La entrega y el pago los marcas tú desde el panel.</p><button class="btn ancho">Agregar</button></form>'; },
  nombre(d) { return tit('Cambiar mi nombre') + `<form data-f="nombre" novalidate><label class="et" for="mn">Tu nombre</label><input class="campo" id="mn" name="nombre" maxlength="24" autocomplete="off" value="${esc(d.yo?.nombre || '')}"><button class="btn ancho">Guardar</button></form>`; }
});

const ERRORES = { espera: 'Demasiados intentos. Espera 10 minutos', clave: 'Esa clave no es', sinclave: 'Falta crear la clave de garzones en el panel', nombre: 'Escribe tu nombre', ocupado: 'Ese nombre ya lo usa otra persona' };
Object.assign(ACC, {
  asignar() { ui.asigna = !ui.asigna; pintarHoja(); },
  asigna(x) { const [n, id] = x.split('|'); ui.asigna = false; cambiar(d => { d.mesas[n].garzon = id; }, 'asignar', { p_mesa: +n, p_garzon: id }); avisar(`Mesa ${n} para ${nombreDe(leer(), id)}`); },
  clavegarzon() { ui.vista = 'clavegarzon'; pintarHoja(); },
  nuevogarzon() { ui.vista = 'nuevogarzon'; pintarHoja(); },
  cambianombre() { ui.vista = 'nombre'; pintarHoja(); },
  quitagarzon(x) { if (seguro('g' + x)) cambiar(d => { d.garzones = d.garzones.filter(g => g.id !== x); Object.values(d.mesas).forEach(m => { if (m.garzon === x) m.garzon = null; }); }, 'quitar_garzon', { p_garzon: x }); },
  corrige(x) { ui.corrige = x; ui.cuenta = false; ui.seguro = null; pintarHoja(); hoja.scrollTop = 0; },
  cobrar(x) { ui.pago = { mesa: x, pct: 10, otro: false, medio: null, recibido: '' }; ui.vista = 'pago'; pintarHoja(); hoja.scrollTop = 0; },
  propina(x) { const f = ui.pago; f.otro = x === 'otro'; f.pct = f.otro ? '' : +x; pintarHoja(); if (f.otro) hoja.querySelector('#pg-p').focus(); },
  medio(x) { ui.pago.medio = x; pintarHoja(); if (x === 'efectivo') hoja.querySelector('.vuelto').scrollIntoView({ block: 'end' }); },
  billete(x) { ui.pago.recibido = pesos(+x); pintarHoja(); },
  async confirmapago() {
    const f = ui.pago, c = calculo(leer()); if (!c.listo || ui.pagando) return;
    ui.pagando = true; pintarHoja(); let r = null;
    const bien = await enCola(async () => { const o = ++orden; r = await insistir('cobrar', { p_mesa: +f.mesa, p_ids: c.ids, p_porcentaje: c.pct, p_medio: f.medio, p_recibido: f.medio === 'efectivo' ? c.da : null, p_carta: leer().cartaVersion }); adoptar(r, o); });
    ui.pagando = false;
    if (!bien) return pintarHoja();
    if (r.error) { pintar(); return avisar(r.error === 'monto' ? 'Lo que pagaron no alcanza' : 'La cuenta cambió. Revísala antes de cobrar'); }
    if (ui.vista === 'pago' && ui.pago === f) ui.vista = null;
    pintar(); avisar(`Mesa ${f.mesa} pagada${c.vuelto > 0 && f.medio === 'efectivo' ? '. Vuelto: ' + pesos(c.vuelto) : ''}`);
  },
  async anulapago(x) {
    if (!seguro('p' + x)) return; let r = null;
    const bien = await enCola(async () => { const o = ++orden; r = await insistir('anular_pago', { p_id: x, p_carta: leer().cartaVersion }); adoptar(r, o); });
    if (bien) avisar(r.error === 'ocupada' ? 'Esa mesa ya tiene otra cuenta abierta' : 'Pago anulado. La mesa volvió a quedar por cobrar');
  }
});
/* Al escribir montos se actualiza lo calculado sin tocar el campo, para no cerrar el teclado. */
document.addEventListener('input', e => {
  const k = e.target.dataset?.pago; if (!k || ui.vista !== 'pago') return;
  if (k === 'recibido') { const v = numero(e.target.value); e.target.value = v ? pesos(v) : ''; }
  else e.target.value = e.target.value.replace(/[^\d.,]/g, '');
  ui.pago[k] = e.target.value;
  const t = document.createElement('template'), html = `<div class="pap">${HOJAS.pago(leer())}</div>`; t.innerHTML = html;
  t.content.querySelectorAll('[data-p]').forEach(n => { const v = hoja.querySelector(`[data-p="${n.dataset.p}"]`); if (v) v.innerHTML = n.innerHTML; });
  hojaPrevia = html;
});
Object.assign(FORMAS, {
  clavegarzon(form) {
    const v = form.elements.clave.value.trim(); if (v.length < 6) { form.elements.clave.focus(); return avisar('Necesita 6 letras o números'); }
    ui.vista = null; pintarHoja(); cambiar(d => { d.hayClave = true; }, 'clave_garzones', { p_clave: v }).then(b => b && avisar('Clave de garzones guardada'));
  },
  nuevogarzon(form) {
    const v = form.elements.nombre.value.trim(); if (v.length < 2) { form.elements.nombre.focus(); return avisar('Escribe su nombre'); }
    ui.vista = null; pintarHoja(); cambiar(() => { }, 'sumar_garzon', { p_nombre: v }).then(b => b && avisar('Agregado: ' + v));
  },
  async nombre(form) {
    const v = form.elements.nombre.value.trim(); if (v.length < 2) { form.elements.nombre.focus(); return avisar('Escribe tu nombre'); }
    let r = null; const bien = await enCola(async () => { const o = ++orden; r = await insistir('cambiar_nombre', { p_nombre: v }); if (!r.error) adoptar(r, o); });
    if (!bien) return; if (r.error) return avisar(ERRORES[r.error]); ui.vista = null; pintar(); avisar('Nombre cambiado');
  },
  async entrargarzon(form) {
    const b = form.querySelector('.btn'), e = form.elements;
    if (e.nombre.value.trim().length < 2) { e.nombre.focus(); return avisar('Escribe tu nombre'); }
    if (!e.clave.value) { e.clave.focus(); return avisar('Escribe la clave de garzones'); }
    b.disabled = true; let r; try { r = await rpc('entrar_garzon', { p_clave: e.clave.value.trim(), p_nombre: e.nombre.value }); } catch (x) { b.disabled = false; return avisar('No hay conexión. Revisa el internet y prueba de nuevo'); }
    b.disabled = false; if (!r.token) return avisar(ERRORES[r.error]);
    aviso.classList.remove('ver'); abrirSesion(r.token, true); pintar(); scrollTo(0, 0); consultar();
  }
});
