'use strict';
/* Página del cliente. No carga nada del panel: ese vive en admin/ con su propia clave. */
const carros = {};
const mesaActual = () => { const n = +ruta()[1]; return ruta()[0] === 'mesa' && n >= 1 && n <= MESAS ? n : 0; };
const carro = () => carros[mesaActual()] ??= [];
const nCarro = () => carro().reduce((s, i) => s + i.cant, 0);

/* ---------- vistas ---------- */
function vElegir() {
  return `<div class="cli elegir"><img src="img/emblema.webp" width="560" height="571" alt="Emblema de Entre Cristales"><h1>¿En qué mesa estás?</h1><p>Escanea el código QR de tu mesa o escribe su número.</p>
  <form data-f="mesa" novalidate><label class="et" for="nm">Número de mesa</label><input class="campo" id="nm" name="mesa" inputmode="numeric" maxlength="2" autocomplete="off"><button class="btn ancho">Entrar</button></form></div>`;
}
function vCliente(d) {
  const n = mesaActual(), k = d.carta.find(c => c.id === ruta()[2]), ped = vivos(d.mesas[n]), ult = ped[ped.length - 1], c = nCarro();
  const cuerpo = k ? `<a class="volver" href="#/mesa/${n}"><span aria-hidden="true">‹</span> Volver a la carta</a>
  <h1 class="cinta">${esc(k.nombre)}</h1><ul class="lista">${k.productos.map(({ id }) => {
    const p = PROD[id], ag = !seVende(p), q = carro().filter(x => x.id === id).reduce((s, x) => s + x.cant, 0);
    const sub = ag ? 'Agotado por hoy' : [p.desc, opsHay(p).join(', ')].filter(Boolean).join('. ');
    return `<li class="${ag ? 'agot' : ''}">${mini(p)}<div class="ver"><span>${esc(p.nombre)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}<span class="precio">${pesos(p.precio)}</span>${q ? `<em class="llevas">Llevas ${q}</em>` : ''}</div>
    ${ag ? '' : `<button class="mas" data-a="producto" data-x="${id}" aria-label="Agregar ${esc(p.nombre)}">Agregar</button>`}</li>`;
  }).join('')}</ul><a class="btn sec ancho otra" href="#/mesa/${n}">Ver el resto de la carta</a>`
  : `<h1 class="preg">¿Qué quieres pedir?</h1><nav class="menu" aria-label="Carta">${d.carta.filter(k => k.productos.length).map(k => `<a href="#/mesa/${n}/${k.id}"><span>${esc(k.nombre)}<small>${k.productos.length === 1 ? '1 opción' : k.productos.length + ' opciones'}</small></span><b aria-hidden="true">›</b></a>`).join('')}</nav>
  <button class="btn sec ancho otra" data-a="llamar" ${d.mesas[n].llama ? 'disabled' : ''}>${d.mesas[n].llama ? 'Ya avisamos, van a tu mesa' : 'Llamar a quien atiende'}</button>`;
  return `<div class="cli"><header class="cab"><img src="img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar"><span class="mesa">Mesa ${n}</span></header>
  ${ult ? `<button class="estado" data-a="pedidos"><span><b>${PASOS[paraCliente(ult.estado)]}</b>Pediste a las ${reloj(ult.hora)}</span><i>Ver mi cuenta</i></button>` : ''}
  ${cuerpo}
  <p class="pie">La cuenta y la propina se ven con quien te atiende.<br>Venta de alcohol solo a mayores de 18 años.<br>Fotos referenciales. <a href="creditos.html">Ver créditos</a></p></div>
  ${c ? `<div class="carro"><button class="btn" data-a="carro"><span>Ver mi pedido (${c})</span><span>${pesos(suma(carro()))}</span></button></div>` : ''}`;
}


function vista(d) { return mesaActual() ? vCliente(d) : vElegir(); }
const titulo = () => (mesaActual() ? 'Mesa ' + mesaActual() + ', ' : '') + 'Entre Cristales';

/* ---------- hojas ---------- */
Object.assign(HOJAS, {
  producto(d) {
    const f = ui.forma, p = PROD[f.id], ops = p ? opsHay(p) : [];
    if (!p || !seVende(p)) return tit('Agotado') + '<p class="nota">Este producto se acaba de agotar. Elige otro de la carta.</p>';
    return tit(p.nombre) + (foto(p) ? mini(p, 'grande') : '') + `<p class="precio">${pesos(p.precio)}</p>${p.desc ? `<p>${esc(p.desc)}</p>` : ''}<form data-f="agregar">
    ${ops.length ? `<fieldset><legend>Elige una opción</legend>${ops.map(o => `<label class="op"><input type="radio" name="op" value="${esc(o)}" ${(ops.includes(f.op) ? f.op : ops[0]) === o ? 'checked' : ''}>${esc(o[0].toUpperCase() + o.slice(1))}</label>`).join('')}</fieldset>` : ''}
    ${p.pregunta && !ops.length ? `<label class="et" for="op">${esc(p.pregunta)}</label><input class="campo" id="op" name="op" required maxlength="60" autocomplete="off" value="${esc(f.op || '')}">` : ''}
    <label class="et" for="nota">Algo que debamos saber (opcional)</label><input class="campo" id="nota" name="nota" maxlength="100" autocomplete="off" placeholder="Por ejemplo, ${p.lugar === 'cocina' ? 'sin mayo' : 'poco hielo'}" value="${esc(f.nota || '')}">
    <div class="fila">${cant('forma', '', f.cant)}<button class="btn">Agregar ${pesos(p.precio * f.cant)}</button></div></form>`;
  },
  carro() {
    const c = carro();
    if (!c.length) return tit('Tu pedido') + '<p class="nota">Todavía no agregas nada. Vuelve a la carta y toca + en lo que quieras.</p>';
    return tit('Tu pedido') + `<p class="nota">Mesa ${mesaActual()}</p>${c.map((i, x) => `<div class="it"><div><b>${esc(i.nombre)}</b><small>${detalle(i)}</small><span class="precio">${pesos(i.precio * i.cant)}</span></div>${cant('item', x, i.cant)}</div>`).join('')}
    <div class="total"><span>Total</span><span>${pesos(suma(c))}</span></div><p class="nota">No pagas ahora. La cuenta y la propina se ven con quien te atiende.</p><button class="btn ancho" data-a="enviar" ${ui.enviando ? 'disabled' : ''}>${ui.enviando ? 'Enviando…' : 'Enviar pedido'}</button>`;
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
function nuevoItem(id, n, op = '', nota = '') { return { ...item(id, n, op, nota), precio: PROD[id].precio }; }
const envios = {};
/* Sin randomUUID, que falta en teléfonos antiguos. */
const idPedido = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
/* Saca lo agotado y corrige precios. Responde si el pedido quedó listo para enviar. */
function revisarCarro(n) {
  leer(); const items = carros[n] || [];
  const vale = i => { const p = PROD[i.id]; return p && seVende(p) && (!p.ops.length || opsHay(p).includes(i.op)); };
  const falta = items.filter(i => !vale(i));
  if (falta.length) { carros[n] = items.filter(vale); pintar(); avisar('Se agotó y lo quitamos: ' + falta.map(i => i.nombre).join(', ')); return false; }
  if (items.some(i => i.precio !== PROD[i.id].precio)) { items.forEach(i => i.precio = PROD[i.id].precio); pintar(); avisar('Cambió un precio. Revisa el total y envía de nuevo'); return false; }
  return true;
}
Object.assign(ACC, {
  producto(x) { ui.forma = { id: x, cant: 1 }; ui.vista = 'producto'; pintarHoja(); },
  carro() { ui.vista = 'carro'; pintarHoja(); },
  pedidos() { ui.vista = 'pedidos'; pintarHoja(); },
  async enviar() {
    const n = mesaActual(), items = carro(); if (!items.length || ui.enviando) return;
    if (!revisarCarro(n)) return;
    /* El mismo pedido lleva siempre el mismo número: si se reintenta, el local lo recibe una sola vez. */
    const e = envios[n] ??= { id: idPedido() }; e.firma = JSON.stringify(items);
    ui.enviando = true; enCurso++; pintar();
    let r = null; const o = ++orden;
    try { r = await rpc('pedir', { p_mesa: n, p_id: e.id, p_items: items.map(i => ({ id: i.id, cant: i.cant, op: i.op, nota: i.nota })), p_total: suma(items) }); } catch (x) { }
    ui.enviando = false; enCurso--;
    if (r?.pedidos) {
      carros[n] = []; delete envios[n]; llega(n, r, o); conexion(true);
      if (ui.vista === 'carro') { ui.vista = 'pedidos'; hoja.scrollTop = 0; } pintar(); return avisar('Pedido enviado');
    }
    pintar();
    if (!r) return avisar('No se envió. Revisa tu internet y toca Enviar de nuevo');
    if (r.error === 'mucho') return avisar('Hay muchos pedidos esperando. Avísale a quien te atiende');
    /* Algo cambió en la carta: se trae la nueva y se muestra qué pasó. */
    leer().cartaVersion = null; await consultar(); if (revisarCarro(n)) avisar('La carta cambió. Revisa tu pedido y envía de nuevo');
  },
  async llamar() {
    const n = mesaActual(), m = leer().mesas[n]; m.llama = ahora(); pintar();
    enCurso++;
    try { const o = ++orden; llega(n, await rpc('llamar', { p_mesa: n }), o); } catch (e) { leer().mesas[n].llama = 0; avisar('No pudimos avisar. Revisa tu internet y prueba de nuevo'); }
    enCurso--; pintar();
  }
});
function mover(x, v) {
  const [q, i] = x.split('|');
  if (q === 'forma') { Object.assign(ui.forma, Object.fromEntries(new FormData(hoja.querySelector('form')))); ui.forma.cant = Math.min(20, Math.max(1, ui.forma.cant + v)); return pintarHoja(); }
  if (ui.enviando) return;
  const c = carro(); c[i].cant = Math.min(20, c[i].cant + v); if (c[i].cant < 1) c.splice(i, 1); pintar();
}
Object.assign(FORMAS, {
  agregar(form) {
    if (ui.enviando) return avisar('Espera un momento, estamos enviando tu pedido');
    const f = new FormData(form), i = ui.forma; leer(); if (!PROD[i.id]) return pintarHoja();
    meter(nuevoItem(i.id, i.cant, (f.get('op') || '').trim(), (f.get('nota') || '').trim()));
    ui.vista = null; pintarHoja(); pintar(); avisar('Agregado: ' + PROD[i.id].nombre);
  },
  mesa(form) {
    const n = parseInt(form.elements.mesa.value, 10);
    if (!(n >= 1 && n <= MESAS)) { form.elements.mesa.focus(); return avisar(`Escribe un número del 1 al ${MESAS}`); }
    location.hash = '#/mesa/' + n;
  }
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
  if (e && !ui.enviando && r.pedidos.some(p => p.id === e.id)) { if (e.firma === JSON.stringify(carros[n])) { carros[n] = []; if (ui.vista === 'carro') ui.vista = 'pedidos'; avisar('Tu pedido sí llegó'); } delete envios[n]; }
}
let consultando = false;
async function consultar() {
  const n = mesaActual(); if (!n || consultando || enCurso || document.hidden) return;
  consultando = true; const o = ++orden;
  try { const r = await rpc('ver_mesa', { p_mesa: n, p_carta: leer().cartaVersion }); if (!enCurso) llega(n, r, o); conexion(true); pintar(); } catch (e) { conexion(false); }
  consultando = false;
}
addEventListener('hashchange', consultar);
document.addEventListener('visibilitychange', consultar);
setInterval(consultar, 5000);
setInterval(() => { if (!document.hidden) pintar(); }, 1000);
pintar(); mostrarPuerta(); consultar();
