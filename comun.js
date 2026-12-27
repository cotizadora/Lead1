'use strict';
/* Maqueta: los pedidos se guardan en el navegador (localStorage) y se avisan
   entre pestañas del mismo equipo. El piloto necesita una base de datos. */
/* Carpeta raíz del sitio, para que el panel encuentre las imágenes desde admin/. */
const RAIZ = document.documentElement.dataset.raiz || '';
const CLAVE = 'entre-cristales-v3', MESAS = 24, MIN = 60000;
const $ = s => document.querySelector(s);
const app = $('#app'), hoja = $('#hoja'), aviso = $('#aviso');
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const pesos = n => '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '.');
/* PROD es un índice de la carta guardada; se rehace cada vez que se leen los datos. */
let PROD = {};
function cartaInicial() {
  const sabores = ['Coca-Cola', 'Coca-Cola Zero', 'Sprite', 'Fanta'];
  return CARTA.map((c, i) => ({ id: 'c' + i, nombre: c.categoria.replace(' (de la casa)', ''), lugar: i ? 'barra' : 'cocina', productos: c.productos.map(p => {
    const ops = p.nombre === 'Bebida' ? sabores : p.opciones.filter(o => !o.includes('por definir'));
    return { id: p.id, nombre: p.nombre, precio: p.precio, desc: '', hay: true, ops: ops.map(n => ({ n, hay: true })), pregunta: p.nombre === 'Combinado' ? '¿Qué licor y qué bebida?' : '' };
  }) }));
}
function indexar(carta) { PROD = {}; carta.forEach(c => c.productos.forEach(p => PROD[p.id] = { ...p, lugar: c.lugar, cat: c.id })); }
const opsHay = p => p.ops.filter(o => o.hay).map(o => o.n);
const seVende = p => p.hay && (!p.ops.length || opsHay(p).length > 0);
/* Lo que ve el cliente y lo que maneja el local. La alerta solo termina al entregar o anular. */
const PASOS = { nuevo: 'Recibido', preparando: 'En preparación', lista: 'Listo', entregado: 'Entregado' };
const ESTADOS = { nuevo: 'Sin informar', informada: 'Informada', preparando: 'En proceso', lista: 'Lista para llevar', entregado: 'Entregada', anulado: 'Anulada' };
const FLUJO = ['nuevo', 'informada', 'preparando', 'lista', 'entregado'];
const MARCAR = { informada: 'Marcar informada', preparando: 'Marcar en proceso', lista: 'Marcar lista', entregado: 'Marcar entregada' };
const siguiente = e => FLUJO[FLUJO.indexOf(e) + 1];
const paraCliente = e => e === 'informada' ? 'nuevo' : e;

/* ---------- datos ---------- */
let memoria = null;
function item(id, cant, op = '', nota = '') { return { id, nombre: PROD[id].nombre, precio: PROD[id].precio, lugar: PROD[id].lugar, cant, op, nota }; }
function ejemplo() {
  const t = Date.now(), m = {}, carta = cartaInicial();
  indexar(carta);
  for (let i = 1; i <= MESAS; i++) m[i] = { pedidos: [], llama: 0 };
  const p = (mesa, min, estado, items, fin) => m[mesa].pedidos.push({ id: mesa + '-' + min, hora: t - min * MIN, estado, items, fin: fin ? t - fin * MIN : 0 });
  p(2, 38, 'entregado', [item('p01', 1), item('p13', 3)], 25);
  p(2, 6.2, 'preparando', [item('p13', 2), item('p08', 1)]);
  p(3, 9.6, 'preparando', [item('p04', 1), item('p17', 2)]);
  p(4, 14.3, 'informada', [item('p02', 2, '', 'uno sin mayo'), item('p12', 1, 'Coca-Cola'), item('p34', 1)]);
  p(5, 52, 'entregado', [item('p21', 2), item('p05', 1)], 43);
  p(8, 3.1, 'preparando', [item('p26', 2), item('p07', 1)]);
  p(9, 21.4, 'preparando', [item('p07', 1), item('p29', 2, 'Aperol + tónica')]);
  p(11, 1.2, 'nuevo', [item('p15', 4), item('p06', 1)]);
  p(14, 12.5, 'lista', [item('p01', 1), item('p13', 4)]);
  p(16, 2.4, 'informada', [item('p11', 3), item('p12', 3, 'Sprite')]);
  p(19, 7.3, 'preparando', [item('p32', 2), item('p05', 1)]);
  p(22, 0.5, 'nuevo', [item('p24', 1, 'Margarita simple'), item('p13', 1)]);
  p(23, 31, 'entregado', [item('p03', 2), item('p16', 2)], 19);
  m[5].llama = t - 1 * MIN;
  return { mesas: m, carta, limites: { medio: 5, alto: 10 }, tiempos: [13, 9, 11, 8] };
}
function leer() {
  let d = null;
  try { const s = localStorage.getItem(CLAVE); if (s) d = JSON.parse(s); } catch (e) { }
  if (!d) { if (!memoria) guardar(ejemplo()); d = memoria; }
  indexar(d.carta); return d;
}
function guardar(d) { memoria = d; indexar(d.carta); try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch (e) { } }
function cambiar(f) { const d = leer(); f(d); guardar(d); pintar(); }
const vivos = m => m.pedidos.filter(p => p.estado !== 'anulado');
const suma = items => items.reduce((s, i) => s + i.precio * i.cant, 0);
const totalMesa = m => vivos(m).reduce((s, p) => s + suma(p.items), 0);
const espera = t => { const n = Math.max(0, Math.floor((Date.now() - t) / MIN)); return n < 1 ? 'recién' : n + ' min'; };
const minutos = t => Math.max(0, Math.floor((Date.now() - t) / MIN));
const pendientes = m => m.pedidos.filter(p => p.estado !== 'entregado' && p.estado !== 'anulado');
const NIVEL = { alto: 'Atrasada', medio: 'Atención', bien: 'A tiempo', servida: 'Servida', libre: 'Libre' };
/* El reloj de una mesa parte con su pedido más antiguo sin entregar. */
function situacion(d, m, filtro = 'todo') {
  const pen = pendientes(m).filter(p => filtro === 'todo' || p.items.some(i => i.lugar === filtro)).sort((a, b) => a.hora - b.hora), p = pen[0];
  if (!p) return { nivel: vivos(m).length ? 'servida' : 'libre', pen };
  const min = minutos(p.hora);
  return { p, pen, min, nivel: min >= d.limites.alto ? 'alto' : min >= d.limites.medio ? 'medio' : 'bien' };
}
const reloj = t => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });

/* ---------- estado de la vista ---------- */
const ui = { vista: null };
const ruta = () => location.hash.replace(/^#\/?/, '').split('/');
const detalle = i => [i.op, i.nota].filter(Boolean).map(esc).join('. ');

/* Fotos: cada producto trae la suya en img/p/. Si el local sube otra, queda guardada aparte en el equipo. */
const FOTO_LOCAL = 'entre-cristales-foto-';
function foto(p) {
  if (p.foto === '') return '';
  if (p.foto) { try { return localStorage.getItem(FOTO_LOCAL + p.foto) || ''; } catch (e) { return ''; } }
  return /^p\d\d$/.test(p.id) ? `${RAIZ}img/p/${p.id}.webp` : '';
}
const mini = (p, clase = 'mini') => { const f = foto(p); return f ? `<img class="${clase}" src="${esc(f)}" width="480" height="480" alt="" loading="lazy" decoding="async">` : `<span class="${clase} sinfoto" aria-hidden="true"></span>`; };

/* ---------- piezas ---------- */
const tit = t => `<div class="tit"><h2>${esc(t)}</h2><button type="button" class="cerrar" data-a="cerrar" aria-label="Cerrar">×</button></div>`;
const cant = (q, x, n) => `<div class="cant"><button type="button" data-a="menos" data-x="${q}|${x}" aria-label="Quitar uno">−</button><b>${n}</b><button type="button" data-a="masuno" data-x="${q}|${x}" aria-label="Agregar uno">+</button></div>`;
const lineas = p => p.items.map(i => `<div>${i.cant} ${esc(i.nombre)}${detalle(i) ? `<small class="nota" style="display:block;margin:0">${detalle(i)}</small>` : ''}</div>`).join('');

/* Cada página agrega aquí lo suyo: el cliente en cliente.js y el local en admin.js. */
const HOJAS = {}, FORMAS = {};
const ACC = {
  cerrar() { ui.vista = null; pintarHoja(); },
  menos(x) { mover(x, -1); }, masuno(x) { mover(x, 1); }
};
function seguro(clave) { if (ui.seguro === clave) { ui.seguro = null; return true; } ui.seguro = clave; pintar(); return false; }
/* ---------- pintar ---------- */
let hojaPrevia = '', htmlPrevio = '', rutaPrevia = null;
const recordar = z => { const a = document.activeElement; return z.contains(a) && a.dataset?.a ? `[data-a="${a.dataset.a}"][data-x="${a.dataset.x ?? ''}"]` : null; };
function pintarHoja() {
  document.body.classList.toggle('conmesa', ui.vista === 'mesa');
  if (!ui.vista) { if (hoja.open) hoja.close(); return; }
  const html = `<div class="pap">${HOJAS[ui.vista](leer())}</div>`;
  if (hoja.open && html === hojaPrevia) return;
  hojaPrevia = html;
  const k = recordar(hoja), y = hoja.scrollTop;
  hoja.querySelector('.pap')?.remove(); hoja.insertAdjacentHTML('afterbegin', html);
  if (!hoja.open) { hoja.showModal(); hoja.scrollTop = 0; } else { hoja.scrollTop = y; if (k) hoja.querySelector(k)?.focus(); }
}
function pintar() {
  const d = leer(), nueva = location.hash !== rutaPrevia; rutaPrevia = location.hash;
  if (nueva) ui.vista = null;
  const html = vista(d);
  if (nueva || html !== htmlPrevio) {
    htmlPrevio = html;
    const k = recordar(app), y = scrollY;
    app.innerHTML = html;
    document.title = titulo();
    scrollTo(0, nueva ? 0 : y);
    if (k && !nueva) app.querySelector(k)?.focus({ preventScroll: true });
  }
  if (ui.vista !== 'producto') pintarHoja();
}
let tAviso;
function avisar(t) { const a = aviso; (hoja.open ? hoja : document.body).append(a); a.textContent = t; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 2400); }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) { if (b.tagName === 'A') e.preventDefault(); if (!b.disabled) ACC[b.dataset.a](b.dataset.x); }
  else if (e.target === hoja) {
    /* Con una mesa abierta, tocar otra en el mapa pasa directo a esa. */
    const otra = ui.vista === 'mesa' && [...app.querySelectorAll('.m')].find(m => { const q = m.getBoundingClientRect(); return e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom; });
    const q = hoja.getBoundingClientRect(), dentro = e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom;
    if (dentro) return; if (otra) ACC.mesa(otra.dataset.x); else ACC.cerrar();
  }
});
document.addEventListener('submit', e => { e.preventDefault(); FORMAS[e.target.dataset.f](e.target); });
hoja.addEventListener('close', () => { ui.vista = null; document.body.classList.remove('conmesa'); document.body.append(aviso); });
addEventListener('hashchange', pintar);
addEventListener('storage', e => { if (e.key === CLAVE || e.key === null) pintar(); });
