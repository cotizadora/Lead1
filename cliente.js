'use strict';
/* Página del cliente. No carga nada del panel: ese vive en admin/ con su propia clave. */
/* Lo elegido se guarda en el teléfono por 2 horas: recargar o volver a escanear el QR no lo borra. */
const GUARDADO = 'entre-cristales-carro';
const anterior = (() => { try { const g = JSON.parse(localStorage.getItem(GUARDADO)); return Date.now() - g.hora < 120 * MIN ? g : null; } catch (e) { return null; } })();
/* Sin randomUUID, que falta en teléfonos antiguos. */
const alAzar = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
const carros = anterior?.carros || {}, envios = anterior?.envios || {}, equipo = anterior?.equipo || alAzar();
const mesaActual = () => { const n = +ruta()[1]; return ruta()[0] === 'mesa' && n >= 1 && n <= MESAS ? n : 0; };
const carro = () => carros[mesaActual()] ??= [];
const nCarro = () => carro().reduce((s, i) => s + i.cant, 0);

/* ---------- vistas ---------- */
function vElegir() {
  return `<div class="cli elegir"><img src="img/emblema.webp" width="560" height="571" alt="Emblema de Entre Cristales"><h1>¿En qué mesa estás?</h1><p>Escanea el código QR de tu mesa o escribe su número.</p>
  <form data-f="mesa" novalidate><label class="et" for="nm">Número de mesa</label><input class="campo" id="nm" name="mesa" inputmode="numeric" maxlength="2" autocomplete="off"><button class="btn ancho">Entrar</button></form></div>`;
}
/* La cantidad se maneja siempre en la misma línea. Cada sabor o tipo tiene la suya. */
const llevas = (id, op) => carro().filter(x => x.id === id && x.op === op).reduce((s, x) => s + x.cant, 0);
function botonera(p, op = '') {
  const q = llevas(p.id, op), x = esc(p.id + (op ? '|' + op : ''));
  return q ? cant('prod', x, q) : `<button class="mas" data-a="${op ? 'opcion' : 'producto'}" data-x="${x}" aria-label="Agregar ${esc(p.nombre + (op ? ' ' + op : ''))}">Agregar</button>`;
}
function vProducto(p) {
  const ag = !seVende(p), sub = ag ? 'Agotado por hoy' : p.desc;
  const cab = `${mini(p)}<div class="ver"><span>${esc(p.nombre)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}<span class="precio">${pesos(p.precio)}</span></div>`;
  if (ag || directo(p)) return `<li class="${ag ? 'agot' : ''}">${cab}${ag ? '' : botonera(p)}</li>`;
  const fila = (op, hay = true) => `<div class="tipo ${hay ? '' : 'agot'}"><span>${esc(op[0].toUpperCase() + op.slice(1))}</span>${hay ? botonera(p, op) : '<em>Agotado</em>'}</div>`;
  if (p.ops.length) return `<li class="con">${cab}<div class="tipos">${p.ops.map(o => fila(o.n, o.hay)).join('')}</div></li>`;
  const suyos = [...new Set(carro().filter(x => x.id === p.id).map(x => x.op))];
  return `<li class="${suyos.length ? 'con' : ''}">${cab}${suyos.length ? `<div class="tipos">${suyos.map(o => fila(o)).join('')}<button class="lnk" data-a="producto" data-x="${esc(p.id)}">Agregar otro distinto</button></div>` : botonera(p)}</li>`;
}
function vCliente(d) {
  const n = mesaActual(), k = d.carta.find(c => c.id === ruta()[2]), ped = vivos(d.mesas[n]), ult = ped[ped.length - 1], c = nCarro();
  const cuerpo = k ? `<a class="volver" href="#/mesa/${n}"><span aria-hidden="true">‹</span> Volver a la carta</a>
  <h1 class="cinta">${esc(k.nombre)}</h1><ul class="lista">${k.productos.map(({ id }) => vProducto(PROD[id])).join('')}</ul><a class="btn sec ancho otra" href="#/mesa/${n}">Ver el resto de la carta</a>`
  : `<h1 class="preg">¿Qué quieres pedir?</h1><nav class="menu" aria-label="Carta">${d.carta.filter(k => k.productos.length).map(k => `<a href="#/mesa/${n}/${k.id}"><span>${esc(k.nombre)}<small>${k.productos.length === 1 ? '1 opción' : k.productos.length + ' opciones'}</small></span><b aria-hidden="true">›</b></a>`).join('')}</nav>
  <button class="btn sec ancho otra" data-a="llamar" ${d.mesas[n].llama ? 'disabled' : ''}>${d.mesas[n].llama ? 'Ya avisamos, van a tu mesa' : 'Llamar a quien atiende'}</button>`;
  return `<div class="cli"><header class="cab"><img src="img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar"><span class="mesa">Mesa ${n}</span></header>
  ${ult ? `<button class="estado" data-a="pedidos"><span><b>${PASOS[paraCliente(ult.estado)]}</b>Pediste a las ${reloj(ult.hora)}</span><i>Ver mi cuenta</i></button>` : ''}
  ${cuerpo}
  <p class="pie">La cuenta y la propina se ven con quien te atiende.<br>Venta de alcohol solo a mayores de 18 años.<br>Fotos referenciales. <a href="creditos.html">Ver créditos</a></p></div>
  ${c ? `<div class="carro"><button class="btn" data-a="carro"><span>Ver carrito<b class="cuantos">${c}</b></span><span>${pesos(suma(carro()))}</span></button></div>`
    : historia(n).atras.length ? '<div class="carro"><button class="elegido" data-a="deshacer"><span>Tu carrito quedó vacío</span><u>Deshacer</u></button></div>' : ''}`;
}


function vista(d) { return mesaActual() ? vCliente(d) : vElegir(); }
const titulo = () => (mesaActual() ? 'Mesa ' + mesaActual() + ', ' : '') + 'Entre Cristales';

/* ---------- hojas ---------- */
Object.assign(HOJAS, {
  producto() {
    const p = PROD[ui.forma.id];
    if (!p || !seVende(p)) return tit('Agotado') + '<p class="nota">Este producto se acaba de agotar. Elige otro de la carta.</p>';
    return tit(p.nombre) + `<form data-f="agregar" novalidate><label class="et" for="op">${esc(p.pregunta)}</label><input class="campo" id="op" name="op" maxlength="60" autocomplete="off"><button class="btn ancho">Agregar</button></form>`;
  },
  carro() {
    const c = carro(), h = historia(mesaActual());
    const arriba = tit('Tu carrito') + `<div class="volverse"><button type="button" class="btn sec" data-a="deshacer" ${h.atras.length ? '' : 'disabled'}><span aria-hidden="true">↶</span> Deshacer</button><button type="button" class="btn sec" data-a="rehacer" ${h.adelante.length ? '' : 'disabled'}><span aria-hidden="true">↷</span> Volver a hacer</button></div>`;
    if (!c.length) return arriba + '<p class="nota">Tu carrito está vacío. Toca Agregar en lo que quieras de la carta.</p>';
    return arriba + `${c.map((i, x) => `<div class="it"><div><b>${esc(i.nombre)}</b><small>${ui.nota === x ? esc(i.op) : detalle(i)}</small><span class="precio">${pesos(i.precio * i.cant)}</span></div>${cant('item', x, i.cant)}${ui.nota === x ? `<input class="campo" data-nota="${x}" maxlength="100" autocomplete="off" aria-label="Comentario para ${esc(i.nombre)}" placeholder="Por ejemplo, ${i.lugar === 'cocina' ? 'sin mayo' : 'poco hielo'}" value="${esc(i.nota)}">` : `<button type="button" class="lnk" data-a="nota" data-x="${x}">${i.nota ? 'Cambiar comentario' : 'Agregar comentario'}</button>`}</div>`).join('')}
    <div class="total"><span>Total</span><span>${pesos(suma(c))}</span></div><p class="nota">No pagas ahora. La cuenta y la propina se ven con quien te atiende.</p><div class="pidepie"><button type="button" class="btn sec" data-a="cerrar">Agregar más</button><button class="btn" data-a="enviar" ${ui.enviando ? 'disabled' : ''}>${ui.enviando ? 'Enviando…' : 'Pedir ahora'}</button></div>`;
  },
  pedidos(d) {
    const m = d.mesas[mesaActual()], orden = Object.keys(PASOS);
    const ped = vivos(m).slice().reverse();
    return tit('Mi cuenta') + `<p class="nota">Mesa ${mesaActual()}</p>` + (ped.length ? ped.map(p => `<div class="ronda"><p><span>Pediste a las ${reloj(p.hora)}${p.estado === 'entregado' ? '' : ', hace ' + minutos(p.hora) + ' min'}</span><span>${pesos(suma(p.items))}</span></p><ol class="pasos">${orden.map((o, i) => `<li class="${i <= orden.indexOf(paraCliente(p.estado)) ? 'ok' : ''}">${PASOS[o]}</li>`).join('')}</ol>${lineas(p)}</div>`).join('') + `<div class="total"><span>Total</span><span>${pesos(totalMesa(m))}</span></div>` : '<p>Esta mesa no tiene pedidos.</p>') + `
    <button class="btn sec ancho" data-a="llamar" ${m.llama ? 'disabled' : ''}>${m.llama ? 'Ya avisamos, van a tu mesa' : 'Llamar a quien atiende'}</button>`;
  }
});

/* ---------- acciones ---------- */
function meter(it) {
  const c = carro(), ya = c.find(x => x.id === it.id && x.op === it.op && x.nota === it.nota);
  if (ya) ya.cant += it.cant; else c.push(it);
}
const directo = p => !p.ops.length && !p.pregunta;
function sumar(id, op = '') {
  if (ui.enviando) return avisar('Espera un momento, estamos enviando tu pedido');
  leer(); if (!PROD[id] || !seVende(PROD[id])) { pintar(); return avisar('Se acaba de agotar'); }
  const c = carro(); if (c.length >= 30) return avisar('Pide esto primero y después sigues agregando');
  if (c.find(x => x.id === id && x.op === op && !x.nota)?.cant >= 20) return avisar('El máximo es 20');
  meter(item(id, 1, op)); cambioCarro(); pintar();
}

/* ---------- deshacer y volver a hacer ----------
   Se guarda cómo estaba el pedido antes de cada cambio. Escribir un comentario cuenta como un solo cambio. */
const historias = {};
const historia = n => historias[n] ??= { atras: [], adelante: [], ahora: JSON.stringify(carros[n] || []), marca: null };
function vaciar(n) { carros[n] = []; delete historias[n]; }
function cambioCarro(marca = null) {
  const n = mesaActual(), h = historia(n), va = JSON.stringify(carro());
  if (va !== h.ahora) { if (!marca || marca !== h.marca) h.atras.push(h.ahora); h.ahora = va; h.adelante = []; h.marca = marca; }
  guardarCarro(); clearTimeout(relojCarro); relojCarro = setTimeout(contar, 250);
}
function moverHistoria(de, a) {
  const n = mesaActual(), h = historia(n); if (ui.enviando || !h[de].length) return;
  h[a].push(h.ahora); h.ahora = h[de].pop(); h.marca = null; carros[n] = JSON.parse(h.ahora); ui.nota = null;
  guardarCarro(); clearTimeout(relojCarro); relojCarro = setTimeout(contar, 250); pintar();
}

/* ---------- lo que va eligiendo, en vivo para el panel ---------- */
const datosDe = items => items.map(i => ({ id: i.id, cant: i.cant, op: i.op, nota: i.nota }));
const contado = {}, REPETIR = 5 * MIN;
let relojCarro, contando = false;
function guardarCarro() { try { localStorage.setItem(GUARDADO, JSON.stringify({ hora: Date.now(), equipo, carros, envios })); } catch (e) { } }
/* Manda lo elegido si cambió, y lo repite cada 5 minutos para que el panel sepa que siguen ahí. */
async function contar() {
  const n = mesaActual(); if (!n || contando || ui.enviando) return;
  const datos = datosDe(carro()), firma = JSON.stringify(datos), c = contado[n] || { firma: '', hora: 0 };
  if (c.firma === firma && (firma === '[]' || document.hidden || Date.now() - c.hora < REPETIR)) return;
  contando = true; let bien = false;
  try { await rpc('elegir', { p_mesa: n, p_equipo: equipo, p_items: datos }); contado[n] = { firma, hora: Date.now() }; bien = true; } catch (e) { }
  contando = false;
  if (bien && firma !== JSON.stringify(datosDe(carro()))) contar();
}
/* Saca lo agotado y corrige precios. Responde si el pedido quedó listo para enviar. */
function revisarCarro(n) {
  leer(); const items = carros[n] || [];
  const vale = i => { const p = PROD[i.id]; return p && seVende(p) && (!p.ops.length || opsHay(p).includes(i.op)); };
  const falta = items.filter(i => !vale(i));
  if (falta.length) { carros[n] = items.filter(vale); cambioCarro(); pintar(); avisar('Se agotó y lo quitamos: ' + falta.map(i => i.nombre).join(', ')); return false; }
  if (items.some(i => i.precio !== PROD[i.id].precio)) { items.forEach(i => i.precio = PROD[i.id].precio); cambioCarro(); pintar(); avisar('Cambió un precio. Revisa el total y toca Pedir de nuevo'); return false; }
  return true;
}
Object.assign(ACC, {
  /* Un toque agrega. Solo se pregunta cuando hay que escribir cómo lo quieren. */
  producto(x) { leer(); if (!PROD[x]) return pintar(); if (directo(PROD[x])) return sumar(x); ui.forma = { id: x }; ui.vista = 'producto'; pintarHoja(); },
  nota(x) { ui.nota = +x; pintarHoja(); hoja.querySelector('[data-nota]')?.focus(); },
  opcion(x) { const i = x.indexOf('|'); sumar(x.slice(0, i), x.slice(i + 1)); },
  deshacer() { moverHistoria('atras', 'adelante'); },
  rehacer() { moverHistoria('adelante', 'atras'); },
  carro() { ui.nota = null; ui.vista = 'carro'; pintarHoja(); },
  pedidos() { ui.vista = 'pedidos'; pintarHoja(); },
  async enviar() {
    const n = mesaActual(), items = carro(); if (!items.length || ui.enviando) return;
    if (!revisarCarro(n)) return;
    /* El mismo pedido lleva siempre el mismo número: si se reintenta, el local lo recibe una sola vez. */
    const e = envios[n] ??= { id: alAzar() }; e.firma = JSON.stringify(items);
    ui.enviando = true; enCurso++; guardarCarro(); pintar();
    let r = null; const o = ++orden;
    try { r = await rpc('pedir_mesa', { p_mesa: n, p_id: e.id, p_items: datosDe(items), p_total: suma(items), p_equipo: equipo }); } catch (x) { }
    ui.enviando = false; enCurso--;
    if (r?.pedidos) {
      vaciar(n); delete envios[n]; contado[n] = { firma: '[]', hora: Date.now() }; guardarCarro(); llega(n, r, o); conexion(true);
      ui.vista = 'pedidos'; pintar(); hoja.scrollTop = 0; return avisar('Pedido enviado');
    }
    pintar();
    if (!r) return avisar('No se envió. Revisa tu internet y toca Pedir de nuevo');
    if (r.error === 'mucho') return avisar('Hay muchos pedidos esperando. Avísale a quien te atiende');
    /* Algo cambió en la carta: se trae la nueva y se muestra qué pasó. */
    leer().cartaVersion = null; await consultar(); if (revisarCarro(n)) avisar('La carta cambió. Revisa tu pedido y toca Pedir de nuevo');
  },
  async llamar() {
    const n = mesaActual(), m = leer().mesas[n]; m.llama = ahora(); pintar();
    enCurso++;
    try { const o = ++orden; llega(n, await rpc('llamar', { p_mesa: n }), o); } catch (e) { leer().mesas[n].llama = 0; avisar('No pudimos avisar. Revisa tu internet y prueba de nuevo'); }
    enCurso--; pintar();
  }
});
function mover(x, v) {
  const [q, i, ...r] = x.split('|'), op = r.join('|');
  if (ui.enviando) return;
  if (q === 'prod' && v > 0) return sumar(i, op);
  const c = carro(), k = q === 'prod' ? c.map(x => x.id === i && x.op === op).lastIndexOf(true) : +i; if (!c[k] || c[k].cant + v > 20) return;
  c[k].cant += v; if (c[k].cant < 1) { c.splice(k, 1); ui.nota = null; } cambioCarro(); pintar();
}
Object.assign(FORMAS, {
  agregar(form) { const op = form.elements.op.value.trim(); if (!op) { form.elements.op.focus(); return avisar('Cuéntanos cuál quieres'); } ui.vista = null; pintarHoja(); sumar(ui.forma.id, op); },
  mesa(form) {
    const n = parseInt(form.elements.mesa.value, 10);
    if (!(n >= 1 && n <= MESAS)) { form.elements.mesa.focus(); return avisar(`Escribe un número del 1 al ${MESAS}`); }
    location.hash = '#/mesa/' + n;
  }
});

/* Al escribir el comentario se guarda solo, sin redibujar la pantalla. */
document.addEventListener('input', e => {
  const x = e.target.dataset?.nota, i = x !== undefined && carro()[x]; if (!i) return;
  i.nota = e.target.value.trim().slice(0, 100); cambioCarro('nota' + x);
  hoja.querySelectorAll('.volverse button').forEach((b, k) => b.disabled = !historia(mesaActual())[k ? 'adelante' : 'atras'].length);
  hojaPrevia = `<div class="pap">${HOJAS.carro(leer())}</div>`;
});

/* ---------- la puerta ----------
   Aparece al llegar a una mesa. El sonido solo puede partir con el toque de la persona. */
const puerta = $('#puerta'), sonido = new Audio('sonido/compuerta.mp3');
sonido.preload = 'auto';
let mesaVista = 0, relojPuerta;
function cerrarPuerta() { clearTimeout(relojPuerta); puerta.hidden = true; puerta.className = ''; app.inert = false; document.body.classList.remove('conpuerta'); }
function mostrarPuerta() {
  const n = mesaActual(), antes = mesaVista; mesaVista = n;
  if (!n) return cerrarPuerta();
  if (n === antes || ruta()[2]) return;
  $('#puerta .placa').textContent = 'Mesa ' + n;
  clearTimeout(relojPuerta); puerta.className = ''; puerta.hidden = false; app.inert = true; document.body.classList.add('conpuerta');
  $('#abrir').focus({ preventScroll: true });
}
$('#abrir').addEventListener('click', () => {
  if (puerta.classList.contains('abre')) return;
  puerta.classList.add('abre'); sonido.currentTime = 0; sonido.play().catch(() => { });
  navigator.vibrate?.([60, 260, 60, 200, 60]);
  relojPuerta = setTimeout(cerrarPuerta, matchMedia('(prefers-reduced-motion:reduce)').matches ? 500 : 3700);
});
addEventListener('hashchange', mostrarPuerta);

/* ---------- al día con el local ---------- */
function llega(n, r, o) {
  if (!r?.pedidos || o < recibido) return;
  recibir(r, o);
  leer().mesas[n] = { pedidos: r.pedidos, llama: r.llama };
  /* Si el envío pareció fallar pero sí llegó, no se vuelve a pedir lo mismo. */
  const e = envios[n];
  if (e && !ui.enviando && r.pedidos.some(p => p.id === e.id)) { if (e.firma === JSON.stringify(carros[n])) { vaciar(n); if (ui.vista === 'carro') ui.vista = 'pedidos'; avisar('Tu pedido sí llegó'); } delete envios[n]; guardarCarro(); contar(); }
}
let consultando = false;
async function consultar() {
  const n = mesaActual(); if (!n || consultando || enCurso || document.hidden) return;
  consultando = true; const o = ++orden;
  try { const r = await rpc('ver_mesa', { p_mesa: n, p_carta: leer().cartaVersion }); if (!enCurso) llega(n, r, o); conexion(true); pintar(); } catch (e) { conexion(false); }
  consultando = false;
}
addEventListener('hashchange', consultar);
document.addEventListener('visibilitychange', () => { consultar(); if (!document.hidden) contar(); });
setInterval(() => { consultar(); contar(); }, 5000);
setInterval(() => { if (!document.hidden) pintar(); }, 1000);
pintar(); mostrarPuerta(); consultar(); contar();
