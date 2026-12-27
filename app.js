'use strict';
/* Maqueta: los pedidos se guardan en el navegador (localStorage) y se avisan
   entre pestañas del mismo equipo. El piloto necesita una base de datos. */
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
const embebido = new URLSearchParams(location.search).has('marco');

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
const carros = {}, ui = { filtro: 'todo', tab: 'mapa', vista: null, forma: null, voz: false };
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
  <small>En el panel puedes activar las alertas con voz.<br>Es una maqueta: los pedidos quedan solo en este teléfono o computador.</small></section>
  ${matchMedia('(min-width:1100px)').matches ? `<section class="dual"><p>Lo que ve el cliente en la mesa 7</p><iframe title="Vista del cliente" src="${url}#/mesa/7"></iframe></section>
  <section class="dual p"><p>Lo que ve el local</p><iframe title="Panel del local" src="${url}#/panel"></iframe></section>` : ''}</div>`;
}

function vCliente(d) {
  const n = mesaActual(), k = d.carta.find(c => c.id === ruta()[2]), ped = vivos(d.mesas[n]), ult = ped[ped.length - 1], c = nCarro();
  const cuerpo = k ? `<a class="volver" href="#/mesa/${n}"><span aria-hidden="true">‹</span> Volver a la carta</a>
  <h1 class="cinta">${esc(k.nombre)}</h1><ul class="lista">${k.productos.map(({ id }) => {
    const p = PROD[id], ag = !seVende(p), q = carro().filter(x => x.id === id).reduce((s, x) => s + x.cant, 0);
    const sub = ag ? 'Agotado por hoy' : [p.desc, opsHay(p).join(', ')].filter(Boolean).join('. ');
    return `<li class="${ag ? 'agot' : ''}"><div class="ver"><span>${esc(p.nombre)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}<span class="precio">${pesos(p.precio)}</span>${q ? `<em class="llevas">Llevas ${q}</em>` : ''}</div>
    ${ag ? '' : `<button class="mas" data-a="producto" data-x="${id}" aria-label="Agregar ${esc(p.nombre)}">Agregar</button>`}</li>`;
  }).join('')}</ul><a class="btn sec ancho otra" href="#/mesa/${n}">Ver el resto de la carta</a>`
  : `<h1 class="preg">¿Qué quieres pedir?</h1><nav class="menu" aria-label="Carta">${d.carta.filter(k => k.productos.length).map(k => `<a href="#/mesa/${n}/${k.id}"><span>${esc(k.nombre)}<small>${k.productos.length === 1 ? '1 opción' : k.productos.length + ' opciones'}</small></span><b aria-hidden="true">›</b></a>`).join('')}</nav>
  <button class="btn sec ancho otra" data-a="llamar" ${d.mesas[n].llama ? 'disabled' : ''}>${d.mesas[n].llama ? 'Ya avisamos, van a tu mesa' : 'Llamar a quien atiende'}</button>`;
  return `<div class="cli"><header class="cab"><img src="img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar"><span class="mesa">Mesa ${n}</span></header>
  ${ult ? `<button class="estado" data-a="pedidos"><span><b>${PASOS[paraCliente(ult.estado)]}</b>Pediste a las ${reloj(ult.hora)}</span><i>Ver mi cuenta</i></button>` : ''}
  ${cuerpo}
  <p class="pie">La cuenta y la propina se ven con quien te atiende.<br>Venta de alcohol solo a mayores de 18 años.${embebido ? '' : '<br><a class="lnk" href="#/">Volver al inicio de la maqueta</a>'}</p></div>
  ${c ? `<div class="carro"><button class="btn" data-a="carro"><span>Ver mi pedido (${c})</span><span>${pesos(suma(carro()))}</span></button></div>` : ''}`;
}

const TABS = [['mapa', 'Mapa de mesas'], ['lista', 'Lista por espera'], ['carta', 'Productos y stock'], ['alertas', 'Ajustar alertas'], ['qr', 'QR para las mesas']];
const menuPanel = () => `<nav class="lado" aria-label="Menú del panel">${TABS.map(([id, t]) => `<button data-a="tab" data-x="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${t}</button>`).join('')}
  <p>Mostrar pedidos de</p>${[['todo', 'Cocina y barra'], ['cocina', 'Solo cocina'], ['barra', 'Solo barra']].map(([f, t]) => `<button data-a="filtro" data-x="${f}" aria-pressed="${ui.filtro === f}">${t}</button>`).join('')}
  ${embebido ? '' : '<p>Maqueta</p><a href="#/mesa/7">Ver como cliente</a><a href="#/">Inicio</a>'}</nav>`;
function vPanel(d) {
  const V = { mapa: vMapa, lista: vLista, carta: vCarta, alertas: vAlertas, qr: vQR };
  return `<div class="pan ${ui.tab === 'mapa' ? 'fijo' : ''}"><aside class="noimp"><img src="img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar">${menuPanel()}</aside>
  <div class="zona"><header class="top noimp"><img src="img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar"><button class="btn sec" data-a="menu">Menú</button></header>
  ${ui.tab === 'mapa' || ui.tab === 'lista' ? vResumen(d) : `<h1 class="noimp">${TABS.find(t => t[0] === ui.tab)[1]}</h1>`}${V[ui.tab](d)}</div></div>`;
}

const mesasDe = d => Object.entries(d.mesas).map(([n, m]) => ({ n, m, s: situacion(d, m, ui.filtro) }));
function vResumen(d) {
  const ms = mesasDe(d), cu = v => ms.filter(x => x.s.nivel === v).length;
  const peor = ms.filter(x => x.s.p).sort((a, b) => a.s.p.hora - b.s.p.hora)[0], L = d.limites;
  const prom = d.tiempos.length ? Math.round(d.tiempos.reduce((a, b) => a + b) / d.tiempos.length) : 0;
  const alarma = peor && peor.s.nivel === 'alto';
  return `${ui.voz ? '' : '<button class="btn voz" data-a="voz">Activar alertas con voz</button>'}
  <button class="urge ${alarma ? 'alto' : ''}" data-a="mesa" data-x="${peor ? peor.n : ''}" ${peor ? '' : 'disabled'}>${peor ? `<b>${alarma ? 'Atender primero' : 'La que más espera'}: Mesa ${peor.n}</b><span>${peor.s.min} min</span>` : '<b>Nadie está esperando</b>'}</button>
  <ul class="ley">${[['alto', L.alto + ' min o más'], ['medio', `${L.medio} a ${L.alto - 1} min`], ['bien', `Menos de ${L.medio}`]].map(([v, t]) => `<li class="${v}"><b>${cu(v)}</b> ${t}</li>`).join('')}<li class="prom">Entrega promedio: <b>${prom} min</b></li></ul>`;
}
function vMapa(d) {
  return `<div class="mapa">${mesasDe(d).map(({ n, m, s }) => {
    const nu = s.pen.some(p => p.estado === 'nuevo');
    return `<button class="m ${s.nivel}" data-a="mesa" data-x="${n}"><span class="nm">Mesa ${n}</span>${s.p ? `<span class="mi">${s.min}<small> min</small></span><span class="hr">Pidió ${reloj(s.p.hora)}</span>` : `<span class="li">${NIVEL[s.nivel]}</span>`}${m.llama ? '<span class="et2 lla">Te llama</span>' : nu ? '<span class="et2">Sin informar</span>' : s.p ? `<span class="ni">${s.p.estado === 'lista' ? 'Lista' : ESTADOS[s.p.estado]}</span>` : ''}</button>`;
  }).join('')}</div>`;
}
function vLista(d) {
  const ms = mesasDe(d).filter(x => x.s.p || x.m.llama).sort((a, b) => Math.min(a.s.p?.hora ?? Infinity, a.m.llama || Infinity) - Math.min(b.s.p?.hora ?? Infinity, b.m.llama || Infinity));
  if (!ms.length) return '<p style="padding:20px 0">Nadie está esperando.</p>';
  return `<div class="mesas">${ms.map(({ n, m, s }) => `<article class="tk ${s.nivel}"><header><h2>Mesa ${n}</h2><span>${s.p ? s.min + ' min' : NIVEL[s.nivel]}</span></header>
    ${m.llama ? `<button class="llama" data-a="atendida" data-x="${n}">Te llama. Marcar como visto</button>` : ''}
    ${s.pen.map(p => `<div class="ped"><p>Pidió a las ${reloj(p.hora)}, hace ${minutos(p.hora)} min</p><p class="dem">${ESTADOS[p.estado]}</p><ul>${p.items.filter(i => ui.filtro === 'todo' || i.lugar === ui.filtro).map(i => `<li><b>${i.cant}</b> ${esc(i.nombre)}${detalle(i) ? `<small>${detalle(i)}</small>` : ''}</li>`).join('')}</ul>
    <button class="btn ${p.estado === 'nuevo' ? '' : 'sec'} ancho" data-a="estado" data-x="${n}|${p.id}|${siguiente(p.estado)}">${MARCAR[siguiente(p.estado)]}</button></div>`).join('')}
    <button class="lnk" data-a="mesa" data-x="${n}">Ver todas las opciones</button></article>`).join('')}</div>`;
}
function vAlertas(d) {
  const L = d.limites;
  return `<div class="ed aj"><section><h2>Amarillo desde</h2><p>La mesa necesita atención.</p><div class="fila2">${cant('medio', '', L.medio)}<span>minutos</span></div></section>
  <section><h2>Rojo y voz desde</h2><p>Se avisa con voz y se repite cada 5 minutos hasta entregar.</p><div class="fila2">${cant('alto', '', L.alto)}<span>minutos</span></div></section>
  <section><h2>Voz</h2><p>${ui.voz ? 'Las alertas con voz están activadas en esta pantalla.' : 'Las alertas con voz están apagadas.'}</p><div class="fila2"><button class="btn ${ui.voz ? 'sec' : ''}" data-a="voz">${ui.voz ? 'Apagar la voz' : 'Activar alertas con voz'}</button><button class="btn sec" data-a="probar">Probar la voz</button></div></section></div>`;
}

function vCarta(d) {
  return `<div class="ed"><p>Lo que cambies aquí aparece de inmediato en la carta del cliente. Toca un producto para cambiar su nombre, precio o sabores.</p>
  <button class="btn ancho" data-a="nuevo" data-x="">Agregar producto</button>
  ${d.carta.map(k => `<section class="grupo"><div class="cat"><h2>${esc(k.nombre)}</h2><button class="lnk" data-a="editacat" data-x="${k.id}">Editar categoría</button></div><ul class="lista">${k.productos.map(p => {
    const no = p.ops.filter(o => !o.hay).map(o => o.n);
    return `<li class="${seVende(p) ? '' : 'nohay'}"><button class="ver" data-a="edita" data-x="${p.id}"><span>${esc(p.nombre)}</span><span class="precio">${pesos(p.precio)}</span>${p.ops.length ? `<em>${esc(opsHay(p).join(', ') || 'Sin opciones en stock')}</em>` : ''}${no.length ? `<em class="falta">No hay: ${esc(no.join(', '))}</em>` : ''}</button><button class="sw" data-a="stock" data-x="${p.id}" aria-label="${esc(p.nombre)}: ${p.hay ? 'hay stock' : 'agotado'}. Cambiar">${p.hay ? 'Hay' : 'Agotado'}</button></li>`;
  }).join('') || '<li><p style="padding:14px 0">Sin productos. El cliente no ve esta categoría.</p></li>'}</ul><button class="btn sec ancho" data-a="nuevo" data-x="${k.id}">Agregar en ${esc(k.nombre)}</button></section>`).join('')}
  <div class="grupo pila"><button class="btn ancho" data-a="nuevacat">Crear una categoría</button><button class="btn sec ancho" data-a="reiniciar">${ui.seguro === 'rei' ? 'Toca otra vez: se borra lo que cambiaste' : 'Volver a los datos de ejemplo'}</button></div></div>`;
}

const PUBLICA = 'https://cotizadora.github.io/Lead1/';
function vQR() {
  const base = /^(localhost|127\.)/.test(location.hostname) ? PUBLICA : location.href.split(/[?#]/)[0];
  return `<div class="noimp pila"><p>Cada mesa tiene su propio código. Son ${MESAS} tarjetas, 4 por hoja carta o A4.</p><a class="btn ancho" href="qr-mesas.pdf" target="_blank" rel="noopener">Abrir PDF para imprimir</a><button class="btn sec ancho" data-a="imprimir" data-x="">Imprimir desde aquí</button></div><div class="qrs">${Array.from({ length: MESAS }, (_, i) => {
    const q = qrcode(0, 'M'); q.addData(base + '#/mesa/' + (i + 1)); q.make();
    return `<div class="qrc"><div class="qr" id="qr${i + 1}"><img src="img/emblema.webp" width="560" height="571" alt="Entre Cristales Bar"><h2>Mesa ${i + 1}</h2>${q.createSvgTag({ cellSize: 4, margin: 16, scalable: true })}<p class="fr">Pide desde tu mesa</p><ol><li>Escanea</li><li>Elige</li><li>Te lo llevamos</li></ol><small>La cuenta se paga con quien te atiende</small></div><button class="btn sec ancho noimp" data-a="imprimir" data-x="${i + 1}">Imprimir solo mesa ${i + 1}</button></div>`;
  }).join('')}</div>`;
}

/* ---------- hojas ---------- */
const HOJAS = {
  menu() { return tit('Menú') + menuPanel(); },
  producto(d) {
    const f = ui.forma, p = PROD[f.id], ops = p ? opsHay(p) : [];
    if (!p || !seVende(p)) return tit('Agotado') + '<p class="nota">Este producto se acaba de agotar. Elige otro de la carta.</p>';
    return tit(p.nombre) + `<p class="precio">${pesos(p.precio)}</p>${p.desc ? `<p>${esc(p.desc)}</p>` : ''}<form data-f="agregar">
    ${ops.length ? `<fieldset><legend>Elige una opción</legend>${ops.map(o => `<label class="op"><input type="radio" name="op" value="${esc(o)}" ${(ops.includes(f.op) ? f.op : ops[0]) === o ? 'checked' : ''}>${esc(o[0].toUpperCase() + o.slice(1))}</label>`).join('')}</fieldset>` : ''}
    ${p.pregunta && !ops.length ? `<label class="et" for="op">${esc(p.pregunta)}</label><input class="campo" id="op" name="op" required maxlength="60" autocomplete="off" value="${esc(f.op || '')}">` : ''}
    <label class="et" for="nota">Algo que debamos saber (opcional)</label><input class="campo" id="nota" name="nota" maxlength="100" autocomplete="off" placeholder="Por ejemplo, ${p.lugar === 'cocina' ? 'sin mayo' : 'poco hielo'}" value="${esc(f.nota || '')}">
    <div class="fila">${cant('forma', '', f.cant)}<button class="btn">Agregar ${pesos(p.precio * f.cant)}</button></div></form>`;
  },
  editar(d) {
    const f = ui.edit;
    return tit(f.id ? 'Editar producto' : 'Producto nuevo') + `<form data-f="guardar" novalidate>
    <label class="et" for="e-n">Nombre</label><input class="campo" id="e-n" name="nombre" maxlength="60" autocomplete="off" value="${esc(f.nombre)}">
    <label class="et" for="e-p">Precio en pesos</label><input class="campo" id="e-p" name="precio" inputmode="numeric" maxlength="9" autocomplete="off" value="${esc(f.precio)}">
    <label class="et" for="e-d">Qué trae (opcional)</label><input class="campo" id="e-d" name="desc" maxlength="120" autocomplete="off" value="${esc(f.desc)}">
    <label class="et" for="e-c">Categoría</label><select class="campo" id="e-c" name="cat">${d.carta.map(c => `<option value="${c.id}" ${c.id === f.cat ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
    <h3>Sabores o tipos</h3><p class="nota">El cliente solo ve los que hay. Si no tiene, déjalo vacío.</p>
    ${f.ops.map((o, i) => `<div class="it"><div><b>${esc(o.n)}</b></div><button type="button" class="sw ${o.hay ? '' : 'no'}" data-a="opstock" data-x="${i}" aria-label="${esc(o.n)}: ${o.hay ? 'hay' : 'no hay'}. Cambiar">${o.hay ? 'Hay' : 'No hay'}</button><button type="button" class="lnk" data-a="opquitar" data-x="${i}" aria-label="Quitar ${esc(o.n)}">Quitar</button></div>`).join('')}
    <label class="et" for="e-o" style="margin-top:14px">Nuevo sabor o tipo</label><input class="campo" id="e-o" name="nueva" maxlength="40" autocomplete="off" placeholder="Por ejemplo, Ginger Ale"><button type="button" class="btn sec ancho" data-a="opmas">Sumar a la lista</button>
    <div class="pila" style="margin-top:24px"><button class="btn ancho">Guardar producto</button>${f.id ? `<button type="button" class="lnk" data-a="borrar" data-x="${f.id}">${ui.seguro === 'b' + f.id ? 'Toca otra vez para eliminar' : 'Eliminar producto'}</button>` : ''}</div></form>`;
  },
  categoria(d) {
    const f = ui.edit, i = d.carta.findIndex(c => c.id === f.id), n = i < 0 ? 0 : d.carta[i].productos.length;
    return tit(f.id ? 'Editar categoría' : 'Categoría nueva') + `<form data-f="guardarcat" novalidate><label class="et" for="k-n">Nombre</label><input class="campo" id="k-n" name="nombre" maxlength="40" autocomplete="off" value="${esc(f.nombre)}">
    <fieldset><legend>¿Quién la prepara?</legend>${[['cocina', 'Cocina'], ['barra', 'Barra']].map(([v, t]) => `<label class="op"><input type="radio" name="lugar" value="${v}" ${f.lugar === v ? 'checked' : ''}>${t}</label>`).join('')}</fieldset>
    <div class="pila"><button class="btn ancho">Guardar categoría</button>${f.id ? `${i > 0 ? `<button type="button" class="btn sec ancho" data-a="subir" data-x="${f.id}">Mostrar más arriba en la carta</button>` : ''}<button type="button" class="lnk" data-a="borrarcat" data-x="${f.id}">${ui.seguro === 'k' + f.id ? `Toca otra vez: se borran ${n} productos` : 'Eliminar categoría'}</button>` : ''}</div></form>`;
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
    return tit('Mi cuenta') + `<p class="nota">Mesa ${mesaActual()}</p>` + (ped.length ? ped.map(p => `<div class="ronda"><p><span>Pediste a las ${reloj(p.hora)}${p.estado === 'entregado' ? '' : ', hace ' + minutos(p.hora) + ' min'}</span><span>${pesos(suma(p.items))}</span></p><ol class="pasos">${orden.map((o, i) => `<li class="${i <= orden.indexOf(paraCliente(p.estado)) ? 'ok' : ''}">${PASOS[o]}</li>`).join('')}</ol>${lineas(p)}</div>`).join('') + `<div class="total"><span>Total</span><span>${pesos(totalMesa(m))}</span></div>` : '<p>Esta mesa no tiene pedidos.</p>') + `
    <button class="btn sec ancho" data-a="llamar" ${m.llama ? 'disabled' : ''}>${m.llama ? 'Ya avisamos, van a tu mesa' : 'Llamar a quien atiende'}</button>
    ${embebido ? '' : '<p style="text-align:center;margin-top:10px"><a class="lnk" href="#/panel">Maqueta: ver cómo llega al panel</a></p>'}`;
  },
  mesa(d) {
    const n = ui.mesa, m = d.mesas[n], s = situacion(d, m), pend = pendientes(m).length, sig = otraMesa(d, n);
    const activo = s.nivel === 'alto' || s.nivel === 'medio';
    return `<div class="tit"><h2>Mesa ${n}</h2>${s.p ? `<span class="chapa ${s.nivel}">${s.min} min</span>` : ''}<button type="button" class="cerrar" data-a="cerrar" aria-label="Volver al mapa">×</button></div>`
    + (activo ? '<p class="nota">La alerta sigue activa hasta que marques la comanda como entregada.</p>' : '')
    + (m.llama ? `<button class="llama" data-a="atendida" data-x="${n}">Te llama. Marcar como visto</button>` : '')
    + (m.pedidos.length ? m.pedidos.slice().sort((a, b) => FIN(a) - FIN(b) || a.hora - b.hora).map(p => ronda(n, p)).join('') + `
    <div class="total"><span>Total de la mesa</span><span>${pesos(totalMesa(m))}</span></div>
    <button class="lnk" data-a="cerrarmesa" data-x="${n}">${ui.seguro === 'm' + n ? 'Toca otra vez: se borra la cuenta' : 'Ya pagaron: dejar la mesa libre'}</button>${pend ? `<p class="nota">${pend === 1 ? 'Queda 1 comanda' : `Quedan ${pend} comandas`} sin entregar.</p>` : ''}` : '<p class="nota">Mesa libre, sin comandas.</p>')
    + `<div class="base">${sig ? `<button class="btn ancho" data-a="mesa" data-x="${sig.n}">Ver siguiente: Mesa ${sig.n}${sig.s.p ? ', ' + sig.s.min + ' min' : ' te llama'}</button>` : ''}<button class="btn sec ancho" data-a="cerrar">Volver al mapa</button></div>`;
  }
};
const FIN = p => p.estado === 'entregado' || p.estado === 'anulado';
/* Recorre las mesas pendientes desde la que más espera, y al final vuelve a empezar. */
function otraMesa(d, n) {
  const c = Object.entries(d.mesas).map(([n, m]) => ({ n, m, s: situacion(d, m) })).filter(x => x.s.p || x.m.llama).sort((a, b) => (a.s.p?.hora ?? a.m.llama) - (b.s.p?.hora ?? b.m.llama));
  const o = c[(c.findIndex(x => x.n === String(n)) + 1) % c.length];
  return o && o.n !== String(n) ? o : null;
}
function ronda(n, p) {
  const fin = FIN(p), abre = ui.abre === p.id, sig = siguiente(p.estado), h = p.marcas || {};
  const pasos = FLUJO.filter(e => h[e]).map(e => `${ESTADOS[e]} ${reloj(h[e])}`).join(', ');
  return `<div class="ronda ${p.estado === 'anulado' ? 'anu' : ''}"><p><span>Pidió a las ${reloj(p.hora)}</span><span>${pesos(suma(p.items))}</span></p>
  <p class="dem ${p.estado}">${p.estado === 'entregado' ? `Entregada en ${Math.floor((p.fin - p.hora) / MIN)} min` : p.estado === 'anulado' ? 'Anulada' : `${ESTADOS[p.estado]}, lleva ${minutos(p.hora)} min`}</p>${pasos ? `<small class="nota">${pasos}</small>` : ''}${lineas(p)}
  <div class="pila acc2">${fin ? '' : `<button class="btn ancho" data-a="estado" data-x="${n}|${p.id}|${sig}">${MARCAR[sig]}</button>`}
  <button class="btn sec ancho" data-a="abre" data-x="${p.id}" aria-expanded="${abre}">${abre ? 'Ocultar opciones' : fin ? 'Corregir estado' : 'Más opciones'}</button>
  ${abre ? `<div class="ests"><p>Estado de la comanda</p>${FLUJO.map(e => `<button data-a="estado" data-x="${n}|${p.id}|${e}" aria-pressed="${p.estado === e}">${ESTADOS[e]}</button>`).join('')}${fin ? '' : `<button data-a="repetir" data-x="${n}|${p.id}">Avisar con voz ahora</button><button class="mal" data-a="anular" data-x="${n}|${p.id}">${ui.seguro === p.id ? 'Toca otra vez para anular' : 'Anular comanda'}</button>`}</div>` : ''}</div></div>`;
}
const tit = t => `<div class="tit"><h2>${esc(t)}</h2><button type="button" class="cerrar" data-a="cerrar" aria-label="Cerrar">×</button></div>`;
const cant = (q, x, n) => `<div class="cant"><button type="button" data-a="menos" data-x="${q}|${x}" aria-label="Quitar uno">−</button><b>${n}</b><button type="button" data-a="masuno" data-x="${q}|${x}" aria-label="Agregar uno">+</button></div>`;
const lineas = p => p.items.map(i => `<div>${i.cant} ${esc(i.nombre)}${detalle(i) ? `<small class="nota" style="display:block;margin:0">${detalle(i)}</small>` : ''}</div>`).join('');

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
  const r = ruta()[0], d = leer(), nueva = location.hash !== rutaPrevia; rutaPrevia = location.hash;
  if (!nueva && (r === '')) return;
  if (nueva) ui.vista = null;
  const html = r === 'mesa' ? vCliente(d) : r === 'panel' ? vPanel(d) : vInicio();
  if (nueva || html !== htmlPrevio) {
    htmlPrevio = html;
    const k = recordar(app), y = scrollY;
    app.innerHTML = html;
    document.title = (r === 'mesa' ? 'Mesa ' + mesaActual() + ', ' : r === 'panel' ? 'Panel, ' : '') + 'Entre Cristales';
    scrollTo(0, nueva ? 0 : y);
    if (k && !nueva) app.querySelector(k)?.focus({ preventScroll: true });
  }
  if (ui.vista !== 'producto') pintarHoja();
}
let tAviso;
function avisar(t) { const a = aviso; (hoja.open ? hoja : document.body).append(a); a.textContent = t; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 2400); }
let audio;
function campana() { try { audio ??= new AudioContext(); audio.resume(); [880, 1175].forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .18; o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5); }); } catch (e) { } }

/* ---------- alertas con voz ---------- */
function hablar(t) {
  campana(); navigator.vibrate?.(300);
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(t), vs = speechSynthesis.getVoices().filter(v => v.lang.startsWith('es'));
  u.voice = ['es-CL', 'es-MX', 'es-US', 'es-419'].map(l => vs.find(v => v.lang.replace('_', '-') === l)).find(Boolean) || vs[0] || null;
  u.lang = u.voice?.lang || 'es-CL'; u.rate = .95; speechSynthesis.speak(u);
}
/* Lo ya anunciado: por pedido, el último aviso dado; por mesa, la última llamada. */
const dicho = {}, vistos = new Set(), llamadas = {};
const frase = (n, min, e) => `Atención. La mesa ${n} lleva ${min} ${min === 1 ? 'minuto' : 'minutos'} esperando.${e ? ' Comanda ' + ESTADOS[e].toLowerCase() + '.' : ''}`;
function vigilar(callado = false) {
  const d = leer();
  for (const [n, m] of Object.entries(d.mesas)) {
    if (m.llama && llamadas[n] !== m.llama) { llamadas[n] = m.llama; if (!callado) hablar(`La mesa ${n} está llamando.`); }
    for (const p of pendientes(m)) {
      if (!vistos.has(p.id)) { vistos.add(p.id); if (!callado && p.estado === 'nuevo') hablar(`Pedido nuevo en la mesa ${n}.`); }
      const pasado = minutos(p.hora) - d.limites.alto; if (pasado < 0) continue;
      const aviso = d.limites.alto + Math.floor(pasado / 5) * 5;
      if (dicho[p.id] === aviso) continue;
      dicho[p.id] = aviso; if (!callado) hablar(frase(n, minutos(p.hora), p.estado));
    }
  }
}
async function pantallaEncendida() { try { if (ui.voz) await navigator.wakeLock?.request('screen'); } catch (e) { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) pantallaEncendida(); });

/* ---------- acciones ---------- */
function meter(it) {
  const c = carro(), ya = c.find(x => x.id === it.id && x.op === it.op && x.nota === it.nota);
  if (ya) ya.cant += it.cant; else c.push(it);
}
function nuevoItem(id, n, op = '', nota = '') { return { ...item(id, n, op, nota), precio: PROD[id].precio }; }
function seguro(clave) { if (ui.seguro === clave) { ui.seguro = null; return true; } ui.seguro = clave; pintar(); return false; }
/* Pasa a ui.edit lo escrito en el formulario, antes de volver a dibujarlo. */
function tomar() { const f = Object.fromEntries(new FormData(hoja.querySelector('form'))); for (const k of ['nombre', 'precio', 'desc', 'cat', 'lugar']) if (k in f) ui.edit[k] = f[k].trim(); return f; }
function sumarOpcion() {
  const n = (tomar().nueva || '').trim(); if (!n) return false;
  if (ui.edit.ops.some(o => o.n.toLowerCase() === n.toLowerCase())) { avisar('Ese ya está en la lista'); return false; }
  ui.edit.ops.push({ n, hay: true }); return true;
}
const cid = () => 'n' + Date.now().toString(36);
const sacar = (d, id) => { for (const c of d.carta) { const i = c.productos.findIndex(p => p.id === id); if (i >= 0) return { c, i, p: c.productos.splice(i, 1)[0] }; } };
const ACC = {
  menu() { ui.vista = 'menu'; pintarHoja(); },
  voz() {
    ui.voz = !ui.voz; pantallaEncendida();
    if (!ui.voz) window.speechSynthesis?.cancel();
    else {
      vigilar(true);
      const tarde = mesasDe(leer()).filter(x => x.s.nivel === 'alto').sort((a, b) => b.s.min - a.s.min);
      hablar('Alertas activadas. ' + tarde.map(x => frase(x.n, x.s.min, x.s.p.estado)).join(' '));
    }
    pintar();
  },
  probar() { hablar(frase(4, leer().limites.alto)); },
  producto(x) { ui.forma = { id: x, cant: 1 }; ui.vista = 'producto'; pintarHoja(); },
  carro() { ui.vista = 'carro'; pintarHoja(); },
  pedidos() { ui.vista = 'pedidos'; pintarHoja(); },
  mesa(x) { ui.mesa = x; ui.seguro = null; ui.abre = null; hoja.scrollTop = 0; ui.vista = 'mesa'; pintarHoja(); },
  cerrar() { ui.vista = null; pintarHoja(); },
  menos(x) { mover(x, -1); }, masuno(x) { mover(x, 1); },
  enviar() {
    const n = mesaActual(), items = carro(); if (!items.length) return;
    leer();
    const vale = i => { const p = PROD[i.id]; return p && seVende(p) && (!p.ops.length || opsHay(p).includes(i.op)); };
    const falta = items.filter(i => !vale(i));
    if (falta.length) { carros[n] = items.filter(vale); pintar(); return avisar('Se agotó y lo quitamos: ' + falta.map(i => i.nombre).join(', ')); }
    if (items.some(i => i.precio !== PROD[i.id].precio)) { items.forEach(i => i.precio = PROD[i.id].precio); pintar(); return avisar('Cambió un precio. Revisa el total y envía de nuevo'); }
    carros[n] = []; ui.vista = 'pedidos';
    cambiar(d => d.mesas[n].pedidos.push({ id: Date.now().toString(36), hora: Date.now(), estado: 'nuevo', items }));
    hoja.scrollTop = 0; avisar('Pedido enviado');
  },
  llamar() { cambiar(d => d.mesas[mesaActual()].llama = Date.now()); },
  atendida(x) { cambiar(d => d.mesas[x].llama = 0); },
  estado(x) {
    const [n, id, e] = x.split('|'); let ok = false; ui.abre = null; ui.seguro = null;
    cambiar(d => {
      const p = d.mesas[n].pedidos.find(p => p.id === id); if (!p || p.estado === e) return;
      if (p.estado === 'entregado') { const i = d.tiempos.lastIndexOf(Math.floor((p.fin - p.hora) / MIN)); if (i >= 0) d.tiempos.splice(i, 1); p.fin = 0; }
      p.marcas ??= {}; FLUJO.slice(FLUJO.indexOf(e)).forEach(k => delete p.marcas[k]);
      if (e !== 'nuevo') p.marcas[e] = Date.now();
      p.estado = e; ok = true;
      if (e === 'entregado') { p.fin = Date.now(); d.tiempos.push(Math.floor((p.fin - p.hora) / MIN)); }
    });
    if (ok) avisar(`Mesa ${n}: ${ESTADOS[e].toLowerCase()}`);
  },
  abre(x) { ui.abre = ui.abre === x ? null : x; ui.seguro = null; pintarHoja(); },
  repetir(x) { const [n, id] = x.split('|'), p = leer().mesas[n].pedidos.find(p => p.id === id); if (p) hablar(frase(n, minutos(p.hora), p.estado)); },
  anular(x) { const [n, id] = x.split('|'); if (seguro(id)) cambiar(d => { const p = d.mesas[n].pedidos.find(p => p.id === id); if (p) p.estado = 'anulado'; }); },
  cerrarmesa(x) { if (seguro('m' + x)) { ui.vista = null; cambiar(d => d.mesas[x] = { pedidos: [], llama: 0 }); avisar('Mesa ' + x + ' libre'); } },
  tab(x) { ui.tab = x; ui.vista = null; pintar(); scrollTo(0, 0); }, filtro(x) { ui.filtro = x; ui.vista = null; if (ui.tab !== 'lista') ui.tab = 'mapa'; pintar(); },
  reiniciar() { if (seguro('rei')) { cambiar(d => Object.assign(d, ejemplo())); avisar('Datos de ejemplo cargados'); } },
  imprimir(x) { document.body.classList.toggle('una', !!x); $('.qrc.sola')?.classList.remove('sola'); if (x) $('#qr' + x).parentNode.classList.add('sola'); print(); },
  stock(x) { cambiar(d => d.carta.forEach(c => c.productos.forEach(p => { if (p.id === x) p.hay = !p.hay; }))); avisar(PROD[x].nombre + (PROD[x].hay ? ': hay' : ': agotado')); },
  nuevo(x) { ui.edit = { nombre: '', precio: '', desc: '', cat: x || leer().carta[0]?.id, ops: [] }; if (!ui.edit.cat) return avisar('Primero crea una categoría'); ui.vista = 'editar'; pintarHoja(); },
  edita(x) { leer(); ui.edit = structuredClone(PROD[x]); ui.seguro = null; ui.vista = 'editar'; pintarHoja(); },
  opstock(x) { tomar(); ui.edit.ops[x].hay = !ui.edit.ops[x].hay; pintarHoja(); },
  opquitar(x) { tomar(); ui.edit.ops.splice(x, 1); pintarHoja(); },
  opmas() { if (sumarOpcion()) { pintarHoja(); $('#e-o').focus(); } },
  borrar(x) { tomar(); if (seguro('b' + x)) { ui.vista = null; cambiar(d => sacar(d, x)); avisar('Producto eliminado'); } },
  nuevacat() { ui.edit = { nombre: '', lugar: 'barra' }; ui.vista = 'categoria'; pintarHoja(); },
  editacat(x) { const c = leer().carta.find(c => c.id === x); ui.edit = { id: x, nombre: c.nombre, lugar: c.lugar }; ui.seguro = null; ui.vista = 'categoria'; pintarHoja(); },
  subir(x) { tomar(); cambiar(d => { const i = d.carta.findIndex(c => c.id === x); if (i > 0) d.carta.splice(i - 1, 0, d.carta.splice(i, 1)[0]); }); avisar('Subió un lugar'); },
  borrarcat(x) { tomar(); if (seguro('k' + x)) { ui.vista = null; cambiar(d => d.carta = d.carta.filter(c => c.id !== x)); avisar('Categoría eliminada'); } }
};
function mover(x, v) {
  const [q, i] = x.split('|');
  if (q === 'forma') { Object.assign(ui.forma, Object.fromEntries(new FormData(hoja.querySelector('form')))); ui.forma.cant = Math.min(20, Math.max(1, ui.forma.cant + v)); return pintarHoja(); }
  if (q === 'medio' || q === 'alto') return cambiar(d => { const L = d.limites; L[q] = Math.min(60, Math.max(1, L[q] + v)); if (L.alto <= L.medio) q === 'alto' ? L.medio = Math.max(1, L.alto - 1) : L.alto = L.medio + 1; if (L.alto <= L.medio) L.alto = L.medio + 1; });
  const c = carro(); c[i].cant = Math.min(20, c[i].cant + v); if (c[i].cant < 1) c.splice(i, 1); pintar();
}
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
const FORMAS = {
  agregar(form) {
    const f = new FormData(form), i = ui.forma; leer();
    meter(nuevoItem(i.id, i.cant, (f.get('op') || '').trim(), (f.get('nota') || '').trim()));
    ui.vista = null; pintarHoja(); pintar(); avisar('Agregado: ' + PROD[i.id].nombre);
  },
  guardar() {
    if (hoja.querySelector('#e-o').value.trim() && !sumarOpcion()) return;
    tomar(); const f = ui.edit, v = parseInt(String(f.precio).replace(/\D/g, ''), 10);
    if (!f.nombre) { $('#e-n').focus(); return avisar('Falta el nombre'); }
    if (!(v > 0)) { $('#e-p').focus(); return avisar('Falta el precio'); }
    ui.vista = null;
    cambiar(d => {
      const viejo = f.id && sacar(d, f.id), c = d.carta.find(c => c.id === f.cat) || viejo?.c || d.carta[0];
      const p = { hay: true, pregunta: '', ...viejo?.p, id: f.id || cid(), nombre: f.nombre, precio: v, desc: f.desc, ops: f.ops };
      c.productos.splice(viejo && viejo.c === c ? viejo.i : c.productos.length, 0, p);
    });
    avisar('Guardado: ' + f.nombre);
  },
  guardarcat() {
    tomar(); const f = ui.edit; if (!f.nombre) { $('#k-n').focus(); return avisar('Falta el nombre'); }
    ui.vista = null;
    cambiar(d => { const c = d.carta.find(c => c.id === f.id); if (c) Object.assign(c, { nombre: f.nombre, lugar: f.lugar }); else d.carta.push({ id: cid(), nombre: f.nombre, lugar: f.lugar, productos: [] }); });
    avisar('Categoría guardada');
  }
};
document.addEventListener('submit', e => { e.preventDefault(); FORMAS[e.target.dataset.f](e.target); });
hoja.addEventListener('close', () => { ui.vista = null; document.body.classList.remove('conmesa'); document.body.append(aviso); });
addEventListener('hashchange', pintar);
addEventListener('storage', e => { if (e.key === CLAVE || e.key === null) { pintar(); if (ui.voz) vigilar(); } });
setInterval(() => { if (document.hidden && !ui.voz) return; pintar(); if (ui.voz && ruta()[0] === 'panel') vigilar(); }, 1000);
pintar();
