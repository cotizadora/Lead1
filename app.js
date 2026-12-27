'use strict';
/* Maqueta: los pedidos se guardan en el navegador (localStorage) y se avisan
   entre pestañas del mismo equipo. El piloto necesita una base de datos. */
const CLAVE = 'entre-cristales-v1', MESAS = 12, MIN = 60000;
const $ = s => document.querySelector(s);
const app = $('#app'), hoja = $('#hoja');
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const pesos = n => '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '.');
const PROD = {};
CARTA.forEach((c, i) => c.productos.forEach(p => { PROD[p.id] = { ...p, lugar: i ? 'barra' : 'cocina', libre: (p.opciones[0] || '').includes('por definir') }; if (PROD[p.id].libre) PROD[p.id].opciones = []; }));
const PASOS = { nuevo: 'Recibido', preparando: 'En preparación', entregado: 'Entregado' };
const embebido = new URLSearchParams(location.search).has('marco');

/* ---------- datos ---------- */
let memoria = null;
function item(id, cant, op = '', nota = '') { return { id, nombre: PROD[id].nombre, precio: PROD[id].precio, cant, op, nota }; }
function ejemplo() {
  const t = Date.now(), m = {};
  for (let i = 1; i <= MESAS; i++) m[i] = { pedidos: [], llama: 0 };
  const p = (mesa, min, estado, ...items) => m[mesa].pedidos.push({ id: mesa + '-' + min, hora: t - min * MIN, estado, items });
  p(2, 38, 'entregado', item('p01', 1), item('p13', 3));
  p(2, 6, 'preparando', item('p13', 2), item('p08', 1));
  p(4, 4, 'nuevo', item('p02', 2, '', 'uno sin mayo'), item('p12', 1, 'Coca-Cola'), item('p34', 1));
  p(5, 52, 'entregado', item('p21', 2), item('p05', 1));
  p(9, 11, 'preparando', item('p07', 1), item('p29', 2, 'Aperol + tónica'));
  p(11, 2, 'nuevo', item('p15', 4), item('p06', 1));
  m[5].llama = t - 1 * MIN;
  return { mesas: m, agotados: [], precios: {}, sonido: false };
}
function leer() {
  try { const s = localStorage.getItem(CLAVE); if (s) return JSON.parse(s); } catch (e) { }
  if (!memoria) guardar(ejemplo());
  return memoria;
}
function guardar(d) { memoria = d; try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch (e) { } }
function cambiar(f) { const d = leer(); f(d); guardar(d); pintar(); }
const precio = (d, id) => d.precios[id] ?? PROD[id].precio;
const vivos = m => m.pedidos.filter(p => p.estado !== 'anulado');
const suma = items => items.reduce((s, i) => s + i.precio * i.cant, 0);
const totalMesa = m => vivos(m).reduce((s, p) => s + suma(p.items), 0);
const espera = t => { const n = Math.max(0, Math.floor((Date.now() - t) / MIN)); return n < 1 ? 'recién' : n + ' min'; };
const reloj = t => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });

/* ---------- estado de la vista ---------- */
const carros = {}, ui = { filtro: 'todo', tab: 'mesas', vista: null, forma: null };
const ruta = () => location.hash.replace(/^#\/?/, '').split('/');
const mesaActual = () => { const n = +ruta()[1]; return n >= 1 && n <= MESAS ? n : 1; };
const carro = () => carros[mesaActual()] ??= [];
const nCarro = () => carro().reduce((s, i) => s + i.cant, 0);
const detalle = i => [i.op, i.nota].filter(Boolean).map(esc).join('. ');

/* ---------- vistas ---------- */
function vInicio() {
  const url = location.pathname + '?marco=1';
  return `<div class="inicio par"><section class="portada">
  <img src="img/emblema.webp" width="560" height="571" alt="Emblema de Entre Cristales">
  <h1>Pide desde tu mesa</h1>
  <p>El cliente escanea el QR, arma su pedido y la comanda aparece al instante en el panel del local.</p>
  <div class="acc"><a class="btn" href="#/mesa/7">Entrar como cliente</a><a class="btn sec" href="#/panel">Ver el panel del local</a></div>
  <small>Es una maqueta: los pedidos quedan solo en este teléfono o computador.</small></section>
  ${matchMedia('(min-width:1100px)').matches ? `<section class="dual"><p>Lo que ve el cliente en la mesa 7</p><iframe title="Vista del cliente" src="${url}#/mesa/7"></iframe></section>
  <section class="dual p"><p>Lo que ve el local</p><iframe title="Panel del local" src="${url}#/panel"></iframe></section>` : ''}</div>`;
}

function vCliente(d) {
  const n = mesaActual(), ped = vivos(d.mesas[n]), ult = ped[ped.length - 1], c = nCarro();
  return `<div class="cli"><header class="cab"><img src="img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar"><span class="mesa">Mesa ${n}</span></header>
  ${ult ? `<button class="estado" data-a="pedidos"><span><b>${PASOS[ult.estado]}</b>Pedido de las ${reloj(ult.hora)}</span><i>Ver mi cuenta</i></button>` : ''}
  <nav class="cats" aria-label="Categorías">${CARTA.map((k, i) => `<a href="#c${i}" data-a="cat" data-x="${i}">${esc(k.categoria.replace(' (de la casa)', ''))}</a>`).join('')}</nav>
  ${CARTA.map((k, i) => `<section class="grupo" id="c${i}"><h2 class="cinta">${esc(k.categoria.replace(' (de la casa)', ''))}</h2><ul class="lista">${k.productos.map(({ id }) => {
    const p = PROD[id], ag = d.agotados.includes(id), q = carro().filter(x => x.id === id).reduce((s, x) => s + x.cant, 0);
    const sub = ag ? 'Agotado por hoy' : p.opciones.join(' / ');
    return `<li class="${ag ? 'agot' : ''}"><button class="ver" data-a="producto" data-x="${id}" ${ag ? 'disabled' : ''}><span>${esc(p.nombre)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}</button><span class="precio">${pesos(precio(d, id))}</span>
    ${ag ? '' : `<button class="mas ${q ? 'con' : ''}" data-a="${p.opciones.length || p.libre ? 'producto' : 'sumar'}" data-x="${id}" aria-label="Agregar ${esc(p.nombre)}${q ? ', llevas ' + q : ''}">${q || '+'}</button>`}</li>`;
  }).join('')}</ul></section>`).join('')}
  <p class="pie">La cuenta y la propina se ven con quien te atiende.<br>Venta de alcohol solo a mayores de 18 años.</p></div>
  ${c ? `<div class="carro"><button class="btn" data-a="carro"><span>Ver pedido (${c})</span><span>${pesos(suma(carro()))}</span></button></div>` : ''}`;
}

function vPanel(d) {
  const tab = (id, t) => `<button data-a="tab" data-x="${id}" aria-pressed="${ui.tab === id}">${t}</button>`;
  const cab = `<div class="top noimp"><img src="img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar">
  <div class="tabs">${tab('mesas', 'Mesas')}${tab('carta', 'Carta')}${tab('qr', 'Códigos QR')}</div>
  <div class="der tabs">${ui.tab === 'mesas' ? [['todo', 'Todo'], ['cocina', 'Cocina'], ['barra', 'Barra']].map(([f, t]) => `<button data-a="filtro" data-x="${f}" aria-pressed="${ui.filtro === f}">${t}</button>`).join('') + `<button data-a="sonido" aria-pressed="${!!d.sonido}">Sonido</button>` : ''}</div></div>`;
  return `<div class="pan">${cab}${ui.tab === 'carta' ? vCarta(d) : ui.tab === 'qr' ? vQR() : vMesas(d)}</div>`;
}

function vMesas(d) {
  const cola = [];
  for (const [n, m] of Object.entries(d.mesas)) {
    if (m.llama) cola.push({ n, t: m.llama, ll: 1 });
    m.pedidos.filter(p => p.estado === 'nuevo').forEach(p => cola.push({ n, t: p.hora }));
  }
  cola.sort((a, b) => a.t - b.t);
  const pasa = i => ui.filtro === 'todo' || PROD[i.id].lugar === ui.filtro;
  return `<div class="cola">${cola.length ? `<p>Por atender</p>` + cola.map(c => `<button class="${c.ll ? 'll' : ''}" data-a="mesa" data-x="${c.n}">Mesa ${c.n}${c.ll ? ' llama' : ''}, ${espera(c.t)}</button>`).join('') : '<p>Todo al día. Los pedidos nuevos aparecen aquí.</p>'}</div>
  <div class="mesas">${Object.entries(d.mesas).map(([n, m]) => {
    const ped = vivos(m), nue = ped.find(p => p.estado === 'nuevo'), pre = ped.find(p => p.estado === 'preparando'), prox = nue || pre;
    const llama = m.llama ? `<button class="llama" data-a="atendida" data-x="${n}">Llama a quien atiende. Marcar como visto</button>` : '';
    if (!ped.length) return `<article class="tk lib"><header><h2>Mesa ${n}</h2><span>Libre</span></header>${llama}</article>`;
    const its = ped.flatMap(p => p.items.filter(pasa).map(i => ({ ...i, ok: p.estado === 'entregado' }))).sort((a, b) => a.ok - b.ok);
    const ver = its.slice(0, 6);
    return `<article class="tk act ${nue ? 'nue' : ''}"><header><h2>Mesa ${n}</h2><span>${prox ? (nue ? 'Nuevo, ' : 'Preparando, ') + espera(prox.hora) : 'Todo entregado'}</span></header>${llama}
    <ul>${ver.map(i => `<li class="${i.ok ? 'hecho' : ''}"><b>${i.cant}</b> ${esc(i.nombre)}${detalle(i) ? `<small>${detalle(i)}</small>` : ''}</li>`).join('') || '<li>Nada para esta estación.</li>'}${its.length > 6 ? `<li>y ${its.length - 6} más</li>` : ''}</ul>
    <div class="tot"><button class="lnk" data-a="mesa" data-x="${n}">Ver detalle</button><span>${pesos(totalMesa(m))}</span></div>
    ${prox ? `<button class="btn ${nue ? '' : 'sec'} ancho" data-a="avanza" data-x="${n}|${prox.id}">${nue ? 'Aceptar pedido' : 'Marcar entregado'}</button>` : `<button class="btn sec ancho" data-a="mesa" data-x="${n}">Cobrar y cerrar</button>`}</article>`;
  }).join('')}</div>`;
}

function vCarta(d) {
  return `<div class="ed"><p>Los cambios se ven de inmediato en la carta del cliente. Las cuentas abiertas mantienen su precio.</p>${CARTA.map(k => `<section class="grupo" style="padding-inline:0"><h2>${esc(k.categoria)}</h2><ul class="lista">${k.productos.map(({ id, nombre }) => {
    const a = d.agotados.includes(id);
    return `<li><span>${esc(nombre)}</span><input type="text" inputmode="numeric" data-precio="${id}" value="${precio(d, id)}" aria-label="Precio de ${esc(nombre)}"><button class="sw" data-a="agotar" data-x="${id}" aria-pressed="${a}">${a ? 'Agotado' : 'Disponible'}</button></li>`;
  }).join('')}</ul></section>`).join('')}<p style="margin-top:28px"><button class="btn sec" data-a="reiniciar">Volver a los datos de ejemplo</button></p></div>`;
}

function vQR() {
  const base = location.href.split(/[?#]/)[0];
  return `<div class="noimp"><p>Un código por mesa. Al escanearlo se abre la carta de esa mesa.</p><p style="margin-top:12px"><button class="btn" data-a="imprimir">Imprimir los ${MESAS} códigos</button></p></div><div class="qrs">${Array.from({ length: MESAS }, (_, i) => {
    const q = qrcode(0, 'M'); q.addData(base + '#/mesa/' + (i + 1)); q.make();
    return `<div class="qr"><img src="img/emblema.webp" width="560" height="571" alt=""><h2>Mesa ${i + 1}</h2>${q.createSvgTag({ cellSize: 4, margin: 16, scalable: true })}<b>Escanea y pide desde aquí</b></div>`;
  }).join('')}</div>`;
}

/* ---------- hojas ---------- */
const HOJAS = {
  producto(d) {
    const f = ui.forma, p = PROD[f.id], pr = precio(d, f.id);
    return tit(p.nombre) + `<p class="precio">${pesos(pr)}</p><form data-f="agregar">
    ${p.opciones.length ? `<fieldset><legend>Elige una opción</legend>${p.opciones.map((o, i) => `<label class="op"><input type="radio" name="op" value="${esc(o)}" ${(f.op || p.opciones[0]) === o ? 'checked' : ''}>${esc(o[0].toUpperCase() + o.slice(1))}</label>`).join('')}</fieldset>` : ''}
    ${p.libre ? `<label class="et" for="op">${p.nombre === 'Bebida' ? '¿Qué sabor quieres?' : '¿Qué licor y qué bebida?'}</label><input class="campo" id="op" name="op" required maxlength="60" autocomplete="off" value="${esc(f.op || '')}">` : ''}
    <label class="et" for="nota">Algo que debamos saber (opcional)</label><input class="campo" id="nota" name="nota" maxlength="100" autocomplete="off" placeholder="Por ejemplo, ${p.lugar === 'cocina' ? 'sin mayo' : 'poco hielo'}" value="${esc(f.nota || '')}">
    <div class="fila">${cant('forma', '', f.cant)}<button class="btn">Agregar ${pesos(pr * f.cant)}</button></div></form>`;
  },
  carro() {
    const c = carro();
    if (!c.length) return tit('Tu pedido') + '<p class="nota">Todavía no agregas nada. Vuelve a la carta y toca + en lo que quieras.</p>';
    return tit('Tu pedido') + `<p class="nota">Mesa ${mesaActual()}</p>${c.map((i, x) => `<div class="it"><div><b>${esc(i.nombre)}</b><small>${detalle(i)}</small><span class="precio">${pesos(i.precio * i.cant)}</span></div>${cant('item', x, i.cant)}</div>`).join('')}
    <div class="total"><span>Total</span><span>${pesos(suma(c))}</span></div><p class="nota">No pagas ahora. La cuenta y la propina se ven con quien te atiende.</p><button class="btn ancho" data-a="enviar">Enviar pedido</button>`;
  },
  pedidos(d) {
    const m = d.mesas[mesaActual()], orden = Object.keys(PASOS);
    const ped = vivos(m).slice().reverse();
    return tit('Mi cuenta') + `<p class="nota">Mesa ${mesaActual()}</p>` + (ped.length ? ped.map(p => `<div class="ronda"><p><span>Pedido de las ${reloj(p.hora)}</span><span>${pesos(suma(p.items))}</span></p><ol class="pasos">${orden.map((o, i) => `<li class="${i <= orden.indexOf(p.estado) ? 'ok' : ''}">${PASOS[o]}</li>`).join('')}</ol>${lineas(p)}</div>`).join('') + `<div class="total"><span>Total</span><span>${pesos(totalMesa(m))}</span></div>` : '<p>Esta mesa no tiene pedidos.</p>') + `
    <button class="btn sec ancho" data-a="llamar" ${m.llama ? 'disabled' : ''}>${m.llama ? 'Ya avisamos, van a tu mesa' : 'Llamar a quien atiende'}</button>
    ${embebido ? '' : '<p style="text-align:center;margin-top:10px"><a class="lnk" href="#/panel">Ver cómo llega al panel</a></p>'}`;
  },
  mesa(d) {
    const n = ui.mesa, m = d.mesas[n], pend = vivos(m).some(p => p.estado !== 'entregado');
    return tit('Mesa ' + n) + (m.pedidos.length ? m.pedidos.map(p => `<div class="ronda ${p.estado === 'anulado' ? 'anu' : ''}"><p><span>${reloj(p.hora)}, ${p.estado === 'anulado' ? 'Anulado' : PASOS[p.estado]}</span><span>${pesos(suma(p.items))}</span></p>${lineas(p)}
    ${p.estado === 'nuevo' || p.estado === 'preparando' ? `<div class="fila"><button class="btn" data-a="avanza" data-x="${n}|${p.id}">${p.estado === 'nuevo' ? 'Aceptar pedido' : 'Marcar entregado'}</button><button class="lnk" data-a="anular" data-x="${n}|${p.id}">${ui.seguro === p.id ? 'Toca otra vez para anular' : 'Anular'}</button></div>` : ''}</div>`).join('') + `
    <div class="total"><span>Total a cobrar</span><span>${pesos(totalMesa(m))}</span></div>${pend ? '<p class="nota">Quedan pedidos sin entregar.</p>' : ''}
    <button class="btn sec ancho" data-a="cerrarmesa" data-x="${n}">${ui.seguro === 'm' + n ? 'Toca otra vez para confirmar' : 'Cerrar mesa'}</button>` : '<p class="nota">Mesa libre, sin pedidos.</p>');
  }
};
const tit = t => `<div class="tit"><h2>${esc(t)}</h2><button type="button" class="cerrar" data-a="cerrar" aria-label="Cerrar">×</button></div>`;
const cant = (q, x, n) => `<div class="cant"><button type="button" data-a="menos" data-x="${q}|${x}" aria-label="Quitar uno">−</button><b>${n}</b><button type="button" data-a="masuno" data-x="${q}|${x}" aria-label="Agregar uno">+</button></div>`;
const lineas = p => p.items.map(i => `<div>${i.cant} ${esc(i.nombre)}${detalle(i) ? `<small class="nota" style="display:block;margin:0">${detalle(i)}</small>` : ''}</div>`).join('');

/* ---------- pintar ---------- */
function pintarHoja() {
  if (!ui.vista) { if (hoja.open) hoja.close(); return; }
  const act = document.activeElement, k = hoja.contains(act) && act.dataset?.a ? `[data-a="${act.dataset.a}"][data-x="${act.dataset.x ?? ''}"]` : null, y = hoja.scrollTop;
  hoja.innerHTML = `<div class="pap">${HOJAS[ui.vista](leer())}</div>`;
  if (!hoja.open) { hoja.showModal(); hoja.scrollTop = 0; } else { hoja.scrollTop = y; if (k) hoja.querySelector(k)?.focus(); }
}
let rutaPrevia = null;
function pintar() {
  const r = ruta()[0], d = leer();
  const nueva = location.hash !== rutaPrevia; rutaPrevia = location.hash;
  if (!nueva && (r === '' || app.contains(document.activeElement) && document.activeElement.dataset.precio)) return;
  if (nueva) ui.vista = null;
  const act = document.activeElement, k = app.contains(act) && act.dataset?.a ? `[data-a="${act.dataset.a}"][data-x="${act.dataset.x ?? ''}"]` : null;
  const cx = $('.cats')?.scrollLeft || 0, y = scrollY;
  app.innerHTML = r === 'mesa' ? vCliente(d) : r === 'panel' ? vPanel(d) : vInicio();
  document.title = (r === 'mesa' ? 'Mesa ' + mesaActual() + ', ' : r === 'panel' ? 'Panel, ' : '') + 'Entre Cristales';
  $('#barra').innerHTML = embebido ? '' : `<nav aria-label="Maqueta"><b>Maqueta</b>${[['', 'Inicio'], ['mesa/7', 'Cliente'], ['panel', 'Panel del local']].map(([h, t]) => `<a href="#/${h}" ${h.split('/')[0] === r ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  if (nueva) scrollTo(0, 0); else { scrollTo(0, y); if ($('.cats')) $('.cats').scrollLeft = cx; if (k) app.querySelector(k)?.focus({ preventScroll: true }); }
  marcarCat();
  if (ui.vista !== 'producto') pintarHoja();
}
function marcarCat() {
  const as = document.querySelectorAll('.cats a'); if (!as.length) return;
  let i = 0; document.querySelectorAll('.cli .grupo').forEach((s, n) => { if (s.getBoundingClientRect().top < 140) i = n; });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) i = as.length - 1;
  as.forEach((a, n) => {
    if (n !== i) return a.removeAttribute('aria-current');
    if (a.hasAttribute('aria-current')) return;
    a.setAttribute('aria-current', 'true');
    const c = a.parentNode; c.scrollLeft = a.offsetLeft - c.offsetLeft - (c.clientWidth - a.offsetWidth) / 2;
  });
}
let tAviso;
function avisar(t) { const a = $('#aviso'); (hoja.open ? hoja : document.body).append(a); a.textContent = t; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 2400); }
let audio;
function campana() { try { audio ??= new AudioContext(); audio.resume(); [880, 1175].forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .18; o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5); }); } catch (e) { } }

/* ---------- acciones ---------- */
function meter(it) {
  const c = carro(), ya = c.find(x => x.id === it.id && x.op === it.op && x.nota === it.nota);
  if (ya) ya.cant += it.cant; else c.push(it);
}
function nuevoItem(id, n, op = '', nota = '') { return { ...item(id, n, op, nota), precio: precio(leer(), id) }; }
function seguro(clave) { if (ui.seguro === clave) { ui.seguro = null; return true; } ui.seguro = clave; pintarHoja(); return false; }
const ACC = {
  cat(x) { document.getElementById('c' + x).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); },
  producto(x) { ui.forma = { id: x, cant: 1 }; ui.vista = 'producto'; pintarHoja(); },
  sumar(x) { meter(nuevoItem(x, 1)); pintar(); avisar('Agregado: ' + PROD[x].nombre); },
  carro() { ui.vista = 'carro'; pintarHoja(); },
  pedidos() { ui.vista = 'pedidos'; pintarHoja(); },
  mesa(x) { ui.mesa = x; ui.seguro = null; ui.vista = 'mesa'; pintarHoja(); },
  cerrar() { ui.vista = null; pintarHoja(); },
  menos(x) { mover(x, -1); }, masuno(x) { mover(x, 1); },
  enviar() {
    const n = mesaActual(), items = carro(); if (!items.length) return;
    const d = leer(), falta = items.filter(i => d.agotados.includes(i.id));
    if (falta.length) { carros[n] = items.filter(i => !falta.includes(i)); pintar(); return avisar('Se agotó y lo quitamos: ' + falta.map(i => i.nombre).join(', ')); }
    carros[n] = []; ui.vista = 'pedidos';
    cambiar(d => d.mesas[n].pedidos.push({ id: Date.now().toString(36), hora: Date.now(), estado: 'nuevo', items }));
    hoja.scrollTop = 0; avisar('Pedido enviado');
  },
  llamar() { cambiar(d => d.mesas[mesaActual()].llama = Date.now()); },
  atendida(x) { cambiar(d => d.mesas[x].llama = 0); },
  avanza(x) { const [n, id] = x.split('|'); cambiar(d => { const p = d.mesas[n].pedidos.find(p => p.id === id); if (p) p.estado = p.estado === 'nuevo' ? 'preparando' : 'entregado'; }); },
  anular(x) { const [n, id] = x.split('|'); if (seguro(id)) cambiar(d => { const p = d.mesas[n].pedidos.find(p => p.id === id); if (p) p.estado = 'anulado'; }); },
  cerrarmesa(x) { if (seguro('m' + x)) { ui.vista = null; cambiar(d => d.mesas[x] = { pedidos: [], llama: 0 }); avisar('Mesa ' + x + ' cerrada'); } },
  tab(x) { ui.tab = x; pintar(); scrollTo(0, 0); }, filtro(x) { ui.filtro = x; pintar(); },
  sonido() { cambiar(d => d.sonido = !d.sonido); if (leer().sonido) campana(); },
  agotar(x) { cambiar(d => d.agotados = d.agotados.includes(x) ? d.agotados.filter(i => i !== x) : [...d.agotados, x]); },
  reiniciar() { cambiar(d => Object.assign(d, ejemplo())); avisar('Datos de ejemplo cargados'); },
  imprimir() { print(); }
};
function mover(x, v) {
  const [q, i] = x.split('|');
  if (q === 'forma') { Object.assign(ui.forma, Object.fromEntries(new FormData(hoja.querySelector('form')))); ui.forma.cant = Math.min(20, Math.max(1, ui.forma.cant + v)); return pintarHoja(); }
  const c = carro(); c[i].cant = Math.min(20, c[i].cant + v); if (c[i].cant < 1) c.splice(i, 1); pintar();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) { if (b.tagName === 'A') e.preventDefault(); if (!b.disabled) ACC[b.dataset.a](b.dataset.x); }
  else if (e.target === hoja) ACC.cerrar();
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = new FormData(e.target), i = ui.forma;
  meter(nuevoItem(i.id, i.cant, (f.get('op') || '').trim(), (f.get('nota') || '').trim()));
  ui.vista = null; pintarHoja(); pintar(); avisar('Agregado: ' + PROD[i.id].nombre);
});
document.addEventListener('change', e => {
  const id = e.target.dataset.precio; if (!id) return;
  const v = parseInt(e.target.value.replace(/\D/g, ''), 10);
  if (!(v > 0)) { e.target.value = precio(leer(), id); return avisar('Escribe un precio mayor que cero'); }
  e.target.value = v; cambiar(d => d.precios[id] = v); avisar('Precio guardado');
});
hoja.addEventListener('close', () => { ui.vista = null; document.body.append($('#aviso')); });
addEventListener('hashchange', pintar);
addEventListener('scroll', marcarCat, { passive: true });
const nuevos = d => Object.values(d.mesas).reduce((s, m) => s + m.pedidos.filter(p => p.estado === 'nuevo').length + (m.llama ? 1 : 0), 0);
let previos = 0;
addEventListener('storage', e => { if (e.key !== CLAVE && e.key !== null) return; const d = leer(), n = nuevos(d); if (ruta()[0] === 'panel' && d.sonido && n > previos) campana(); previos = n; pintar(); });
setInterval(() => { if (ruta()[0] === 'panel' && ui.tab === 'mesas') pintar(); }, 20000);
pintar(); previos = nuevos(leer());
