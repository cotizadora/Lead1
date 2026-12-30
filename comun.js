'use strict';
/* Pedidos, carta y contraseña viven en la base de datos (base-de-datos/esquema.sql).
   El navegador solo guarda una copia para abrir rápido. */
/* Carpeta raíz del sitio, para que el panel encuentre las imágenes desde admin/. */
const VERSION = 'Versión 15';
const RAIZ = document.documentElement.dataset.raiz || '';
/* 'panel', 'garzon' o vacío para el cliente. */
const ROL = document.documentElement.dataset.rol || '';
const CLAVE = 'entre-cristales-v5-' + (ROL || 'carta'), MESAS = 24, MIN = 60000;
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
const mesasLibres = () => Object.fromEntries(Array.from({ length: MESAS }, (_, i) => [i + 1, { pedidos: [], llama: 0 }]));
const limpio = () => ({ mesas: mesasLibres(), carta: cartaInicial(), cartaVersion: null, version: null, limites: { medio: 5, alto: 10 }, prom: 0 });
function leer() {
  if (!memoria) { try { memoria = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { } memoria ??= limpio(); }
  indexar(memoria.carta); return memoria;
}
/* El cliente solo guarda la carta: los pedidos siempre se piden de nuevo. */
function guardar(d) { memoria = d; try { localStorage.setItem(CLAVE, JSON.stringify(RAIZ ? d : { ...d, mesas: mesasLibres() })); } catch (e) { } }

/* ---------- conexión ---------- */
const LOCAL = /^(localhost|127\.)/.test(location.hostname);
const SERVIDOR = LOCAL ? location.origin : 'https://korxxdrhnkmfeehghduf.supabase.co';
/* Llave pública: solo permite llamar a las funciones que revisan cada dato. */
const LLAVE = 'sb_publishable_m87NxEWBCpKdsezLmQzQkw_nd-HeyBm';
let desfase = 0, orden = 0, recibido = 0, enCurso = 0, fallas = 0, cola = Promise.resolve();
/* Hora del servidor, para que un teléfono con el reloj corrido no cambie los minutos. */
const ahora = () => Date.now() + desfase;
async function rpc(fn, datos) {
  let r; const corte = new AbortController(), t0 = setTimeout(() => corte.abort(), 12000);
  try { r = await fetch(`${SERVIDOR}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: LLAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(datos), signal: corte.signal }); datos = await r.text(); }
  catch (e) { throw new Error('red'); } finally { clearTimeout(t0); }
  const t = datos; let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { throw new Error('red'); }
  if (!r.ok) throw new Error(['sesion', 'ajena'].includes(j?.message) ? j.message : 'red');
  if (j?.ahora) { const a = j.ahora - Date.now(); if (Math.abs(a - desfase) > 1500) desfase = a; }
  return j;
}
/* Guarda una respuesta con el estado, salvo que ya haya llegado otra más nueva. */
function recibir(r, n) {
  if (n < recibido) return; recibido = n;
  const d = leer();
  if (r.carta) { d.carta = r.carta; limpiarFotos(r.carta); }
  if (r.carta_version !== undefined) d.cartaVersion = r.carta_version;
  if (r.mesas) Object.assign(d, { mesas: r.mesas, version: r.version, limites: r.limites, prom: r.prom || 0, garzones: r.garzones || [], turno: r.turno || null, yo: r.yo });
  guardar(d);
}
function limpiarFotos(carta) {
  const usa = JSON.stringify(carta);
  try { Object.keys(localStorage).filter(k => k.startsWith(FOTO_LOCAL) && !usa.includes(`"${k.slice(FOTO_LOCAL.length)}"`)).forEach(k => localStorage.removeItem(k)); } catch (e) { }
}
/* Aviso fijo cuando se corta la conexión: nadie debe creer que está todo al día si no lo está. */
function conexion(bien) {
  fallas = bien ? 0 : fallas + 1;
  const corte = fallas >= 2; if (document.body.classList.contains('sinred') === corte) return;
  document.body.classList.toggle('sinred', corte); $('#red').hidden = !corte;
}
const vivos = m => m.pedidos.filter(p => p.estado !== 'anulado');
const suma = items => items.reduce((s, i) => s + i.precio * i.cant, 0);
const totalMesa = m => vivos(m).reduce((s, p) => s + suma(p.items), 0);
const espera = t => { const n = Math.max(0, Math.floor((ahora() - t) / MIN)); return n < 1 ? 'recién' : n + ' min'; };
const minutos = t => Math.max(0, Math.floor((ahora() - t) / MIN));
const pendientes = m => m.pedidos.filter(p => p.estado !== 'entregado' && p.estado !== 'anulado');
const NIVEL = { alto: 'Atrasada', medio: 'Atención', bien: 'A tiempo', servida: 'Por cobrar', libre: 'Libre' };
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

/* Fotos: cada producto trae la suya en img/p/. Si el local sube otra, se baja una vez y queda guardada en el equipo. */
const FOTO_LOCAL = 'entre-cristales-foto-', fotos = {};
function guardarFotoLocal(k, f) { fotos[k] = f; try { localStorage.setItem(FOTO_LOCAL + k, f); } catch (e) { } }
function bajarFoto(k) {
  try { const f = localStorage.getItem(FOTO_LOCAL + k); if (f) return fotos[k] = f; } catch (e) { }
  fotos[k] = '';
  rpc('ver_foto', { p_id: k }).then(f => { if (f) { guardarFotoLocal(k, f); pintar(); } }, () => setTimeout(() => delete fotos[k], 5000));
  return '';
}
function foto(p) {
  if (p.foto === '') return '';
  if (p.foto) return fotos[p.foto] ?? bajarFoto(p.foto);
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
  document.body.classList.toggle('conmesa', ui.vista === 'mesa' || ui.vista === 'pago');
  if (!ui.vista) { if (hoja.open) hoja.close(); return; }
  const html = `<div class="pap">${HOJAS[ui.vista](leer())}</div>`;
  if (hoja.open && html === hojaPrevia) return;
  hojaPrevia = html;
  const k = recordar(hoja), y = hoja.scrollTop;
  hoja.querySelector('.pap')?.remove(); hoja.insertAdjacentHTML('afterbegin', html);
  if (!hoja.open) { hoja.showModal(); hoja.scrollTop = 0; } else { hoja.scrollTop = y; if (k) hoja.querySelector(k)?.focus(); }
}
let alPintar = null;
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
  alPintar?.();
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
/* "2 Schop, 1 Chorrillana" */
const resumen = items => items.map(i => `${i.cant} ${i.nombre}${i.op ? ' ' + i.op : ''}`).join(', ');
