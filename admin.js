'use strict';
/* Panel del local. Pide clave antes de mostrar nada. */
Object.assign(ui, { filtro: 'todo', tab: 'mapa', forma: null, voz: false });

/* ---------- acceso ----------
   La clave no se guarda: solo su huella (PBKDF2). En la maqueta vive en este equipo;
   en el piloto debe revisarla el servidor, porque una página sola no puede proteger datos. */
const INICIAL = { sal: '25e9b52512f3e7a20137d8e48c371da4', huella: 'efd6bb3a7780f921ddbe22954f5f6380502987dc0df7477fe4b3485a59957872' };
const CLAVE_ADMIN = 'entre-cristales-acceso', SESION = 'entre-cristales-sesion';
const acceso = () => { try { return JSON.parse(localStorage.getItem(CLAVE_ADMIN)) || INICIAL; } catch (e) { return INICIAL; } };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function huella(clave, sal) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 310000, salt: Uint8Array.from(sal.match(/../g), x => parseInt(x, 16)) }, k, 256));
}
const claveBuena = async c => { const a = acceso(); return await huella(c, a.sal) === a.huella; };
const dentro = () => sessionStorage.getItem(SESION) === acceso().huella;
const campoClave = (id, nombre, texto, auto) => `<label class="et" for="${id}">${texto}</label><input class="campo" type="password" id="${id}" name="${nombre}" autocomplete="${auto}" autocapitalize="none" spellcheck="false" maxlength="60">`;
const verClave = '<label class="op"><input type="checkbox" data-ver>Mostrar lo que escribo</label>';
function vEntrada() {
  return `<div class="entrada"><img src="${RAIZ}img/emblema.webp" width="560" height="571" alt="Entre Cristales Bar"><h1>Panel del local</h1><form data-f="entrar" novalidate><input type="text" name="usuario" value="administrador" autocomplete="username" hidden>${campoClave('c-e', 'clave', 'Contraseña', 'current-password')}${verClave}<button class="btn ancho">Entrar</button></form></div>`;
}

/* ---------- vistas ---------- */
const TABS = [['mapa', 'Mapa de mesas'], ['lista', 'Lista por espera'], ['carta', 'Productos y stock'], ['alertas', 'Ajustar alertas'], ['qr', 'QR para las mesas']];
const menuPanel = () => `<nav class="lado" aria-label="Menú del panel">${TABS.map(([id, t]) => `<button data-a="tab" data-x="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${t}</button>`).join('')}
  <p>Mostrar pedidos de</p>${[['todo', 'Cocina y barra'], ['cocina', 'Solo cocina'], ['barra', 'Solo barra']].map(([f, t]) => `<button data-a="filtro" data-x="${f}" aria-pressed="${ui.filtro === f}">${t}</button>`).join('')}
  <p>Mi acceso</p><button data-a="cambiarclave">Cambiar contraseña</button><button data-a="salir">Cerrar sesión</button></nav>`;
function vPanel(d) {
  const V = { mapa: vMapa, lista: vLista, carta: vCarta, alertas: vAlertas, qr: vQR };
  return `<div class="pan ${ui.tab === 'mapa' ? 'fijo' : ''}"><aside class="noimp"><img src="${RAIZ}img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar">${menuPanel()}</aside>
  <div class="zona"><header class="top noimp"><img src="${RAIZ}img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar"><button class="btn sec" data-a="menu">Menú</button></header>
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
  return `<div class="ed"><p>Lo que cambies aquí aparece de inmediato en la carta del cliente. Toca un producto para cambiar su foto, nombre, precio o sabores.</p>
  <button class="btn ancho" data-a="nuevo" data-x="">Agregar producto</button>
  ${d.carta.map(k => `<section class="grupo"><div class="cat"><h2>${esc(k.nombre)}</h2><button class="lnk" data-a="editacat" data-x="${k.id}">Editar categoría</button></div><ul class="lista">${k.productos.map(p => {
    const no = p.ops.filter(o => !o.hay).map(o => o.n);
    return `<li class="${seVende(p) ? '' : 'nohay'}">${mini(p)}<button class="ver" data-a="edita" data-x="${p.id}"><span>${esc(p.nombre)}</span><span class="precio">${pesos(p.precio)}</span>${p.ops.length ? `<em>${esc(opsHay(p).join(', ') || 'Sin opciones en stock')}</em>` : ''}${no.length ? `<em class="falta">No hay: ${esc(no.join(', '))}</em>` : ''}</button><button class="sw" data-a="stock" data-x="${p.id}" aria-label="${esc(p.nombre)}: ${p.hay ? 'hay stock' : 'agotado'}. Cambiar">${p.hay ? 'Hay' : 'Agotado'}</button></li>`;
  }).join('') || '<li><p style="padding:14px 0">Sin productos. El cliente no ve esta categoría.</p></li>'}</ul><button class="btn sec ancho" data-a="nuevo" data-x="${k.id}">Agregar en ${esc(k.nombre)}</button></section>`).join('')}
  <div class="grupo pila"><button class="btn ancho" data-a="nuevacat">Crear una categoría</button><button class="btn sec ancho" data-a="reiniciar">${ui.seguro === 'rei' ? 'Toca otra vez: se borra lo que cambiaste' : 'Volver a los datos de ejemplo'}</button></div></div>`;
}

const PUBLICA = 'https://cotizadora.github.io/Lead1/';
function vQR() {
  const base = /^(localhost|127\.)/.test(location.hostname) ? PUBLICA : new URL(RAIZ || '.', location.href.split(/[?#]/)[0]).href;
  return `<div class="noimp pila"><p>Cada mesa tiene su propio código. Son ${MESAS} tarjetas, 4 por hoja carta o A4.</p><a class="btn ancho" href="${RAIZ}qr-mesas.pdf" target="_blank" rel="noopener">Abrir PDF para imprimir</a><button class="btn sec ancho" data-a="imprimir" data-x="">Imprimir desde aquí</button></div><div class="qrs">${Array.from({ length: MESAS }, (_, i) => {
    const q = qrcode(0, 'M'); q.addData(base + '#/mesa/' + (i + 1)); q.make();
    return `<div class="qrc"><div class="qr" id="qr${i + 1}"><img src="${RAIZ}img/emblema.webp" width="560" height="571" alt="Entre Cristales Bar"><h2>Mesa ${i + 1}</h2>${q.createSvgTag({ cellSize: 4, margin: 16, scalable: true })}<p class="fr">Pide desde tu mesa</p><ol><li>Escanea</li><li>Elige</li><li>Te lo llevamos</li></ol><small>La cuenta se paga con quien te atiende</small></div><button class="btn sec ancho noimp" data-a="imprimir" data-x="${i + 1}">Imprimir solo mesa ${i + 1}</button></div>`;
  }).join('')}</div>`;
}

function vista(d) { return dentro() ? vPanel(d) : vEntrada(); }
const titulo = () => 'Panel, Entre Cristales';

/* ---------- hojas ---------- */
Object.assign(HOJAS, {
  menu() { return tit('Menú') + menuPanel(); },
  editar(d) {
    const f = ui.edit;
    return tit(f.id ? 'Editar producto' : 'Producto nuevo') + `<form data-f="guardar" novalidate>
    <label class="et" for="e-n">Nombre</label><input class="campo" id="e-n" name="nombre" maxlength="60" autocomplete="off" value="${esc(f.nombre)}">
    <label class="et" for="e-p">Precio en pesos</label><input class="campo" id="e-p" name="precio" inputmode="numeric" maxlength="9" autocomplete="off" value="${esc(f.precio)}">
    <label class="et" for="e-d">Qué trae (opcional)</label><input class="campo" id="e-d" name="desc" maxlength="120" autocomplete="off" value="${esc(f.desc)}">
    <label class="et" for="e-c">Categoría</label><select class="campo" id="e-c" name="cat">${d.carta.map(c => `<option value="${c.id}" ${c.id === f.cat ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
    <h3>Foto</h3><div class="efoto">${f.fotoNueva ? `<img class="grande" src="${f.fotoNueva}" width="480" height="480" alt="Foto nueva">` : f.fotoNueva === '' ? '' : mini(f, 'grande')}<div><label class="btn sec ancho" for="e-f">${f.fotoNueva || (f.fotoNueva !== '' && foto(f)) ? 'Cambiar foto' : 'Subir una foto'}</label><input type="file" id="e-f" accept="image/*">${f.fotoNueva || (f.fotoNueva !== '' && foto(f)) ? '<button type="button" class="lnk" data-a="quitarfoto">Quitar foto</button>' : ''}</div></div>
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
  /* Pensada para atender con apuro: arriba la mesa y su tiempo, al medio qué hay que llevar,
     y cuatro pasos grandes que se marcan con un toque. La cuenta va en su propia vista. */
  mesa(d) {
    const n = ui.mesa, m = d.mesas[n], pen = pendientes(m).sort((a, b) => a.hora - b.hora), sig = otraMesa(d, n);
    const p = pen.find(p => p.id === ui.pedido) || pen[0], cuenta = ui.cuenta || !p, s = situacion(d, m);
    const nivel = !p ? s.nivel : minutos(p.hora) >= d.limites.alto ? 'alto' : minutos(p.hora) >= d.limites.medio ? 'medio' : 'bien';
    return `<header class="mcab ${nivel}"><h2>Mesa ${n}</h2><b>${p ? minutos(p.hora) + ' min' : NIVEL[s.nivel]}</b></header><div class="mcu">`
    + (m.llama ? `<button class="llama" data-a="atendida" data-x="${n}">Esta mesa te llama<span>Ya fui</span></button>` : '')
    + (cuenta ? vCuenta(n, m, pen) : vComanda(n, m, p, pen))
    + `</div><footer class="mpie"><button class="btn sec" data-a="cerrar">Volver al mapa</button>${sig ? `<button class="btn" data-a="mesa" data-x="${sig.n}">Ir a mesa ${sig.n}<small>${sig.s.p ? sig.s.min + ' min' : 'te llama'}</small></button>` : ''}</footer>`;
  },
  clave() {
    return tit('Cambiar contraseña') + `<form data-f="nuevaclave" novalidate><input type="text" name="usuario" value="administrador" autocomplete="username" hidden>${campoClave('c-a', 'actual', 'Contraseña actual', 'current-password')}${campoClave('c-n', 'nueva', 'Contraseña nueva (8 letras o números como mínimo)', 'new-password')}${campoClave('c-r', 'repite', 'Repite la contraseña nueva', 'new-password')}${verClave}
    <p class="nota">Anótala en un lugar seguro. En esta maqueta el cambio vale solo en este equipo.</p><button class="btn ancho">Guardar contraseña</button></form>`;
  }
});
const FIN = p => p.estado === 'entregado' || p.estado === 'anulado';
/* Recorre las mesas pendientes desde la que más espera, y al final vuelve a empezar. */
function otraMesa(d, n) {
  const c = Object.entries(d.mesas).map(([n, m]) => ({ n, m, s: situacion(d, m) })).filter(x => x.s.p || x.m.llama).sort((a, b) => (a.s.p?.hora ?? a.m.llama) - (b.s.p?.hora ?? b.m.llama));
  const o = c[(c.findIndex(x => x.n === String(n)) + 1) % c.length];
  return o && o.n !== String(n) ? o : null;
}
const RANGO = p => FLUJO.indexOf(p.estado);
function vComanda(n, m, p, pen) {
  const h = p.marcas || {}, va = RANGO(p);
  return (pen.length > 1 ? `<div class="turnos"><p>Hay ${pen.length} pedidos por entregar</p>${pen.map(o => `<button data-a="pedido" data-x="${o.id}" aria-pressed="${o === p}"><span>Pedido de las ${reloj(o.hora)}</span><b>${minutos(o.hora)} min</b></button>`).join('')}</div>` : '')
  + `<ul class="llevar${p.items.length > 3 ? " muchas" : ""}">${p.items.map(i => `<li><b>${i.cant}</b><span>${esc(i.nombre)}${i.op ? `<em>${esc(i.op)}</em>` : ''}${i.nota ? `<mark>${esc(i.nota)}</mark>` : ''}</span></li>`).join('')}</ul>
  <div class="marcar" role="group" aria-label="Avance del pedido">${FLUJO.slice(1).map((e, i) => { const k = i + 1, listo = k <= va, toca = k === va + 1; return `<button class="${listo ? 'listo' : toca ? 'toca' : ''}" data-a="paso" data-x="${n}|${p.id}|${e}" aria-pressed="${listo}"><i aria-hidden="true"></i><span>${ESTADOS[e]}</span><small>${listo ? (h[e] ? reloj(h[e]) : '') : toca ? 'Toca aquí' : ''}</small></button>`; }).join('')}</div>
  <button class="vercuenta" data-a="cuenta"><span>Ver la cuenta</span><b>${pesos(totalMesa(m))}</b></button>
  <div class="otras"><button class="lnk" data-a="repetir" data-x="${n}|${p.id}">Avisar con voz</button><button class="lnk" data-a="anular" data-x="${n}|${p.id}">${ui.seguro === p.id ? 'Toca otra vez para anular' : 'Anular este pedido'}</button></div>`;
}
function vCuenta(n, m, pen) {
  if (!m.pedidos.length) return '<p class="vacia">Mesa libre, sin pedidos.</p>';
  return `${pen.length ? '<button class="btn ancho" data-a="pedido" data-x="">Volver al pedido pendiente</button>' : '<p class="vacia">No queda nada por entregar.</p>'}
  <h3>Cuenta de la mesa</h3>${m.pedidos.slice().sort((a, b) => a.hora - b.hora).map(p => `<div class="ronda ${p.estado === 'anulado' ? 'anu' : ''}"><p><span>${reloj(p.hora)}, ${p.estado === 'entregado' ? `entregado en ${Math.floor((p.fin - p.hora) / MIN)} min` : p.estado === 'anulado' ? 'anulado' : 'por entregar'}</span><span>${pesos(suma(p.items))}</span></p>${lineas(p)}</div>${FIN(p) ? `<button class="lnk" data-a="estado" data-x="${n}|${p.id}|lista">${p.estado === 'anulado' ? 'Recuperar este pedido' : 'No se ha entregado'}</button>` : ''}`).join('')}
  <div class="total"><span>Total</span><span>${pesos(totalMesa(m))}</span></div>
  <button class="btn ancho pago" data-a="cerrarmesa" data-x="${n}">${ui.seguro === 'm' + n ? 'Toca otra vez para confirmar' : 'Ya pagaron, liberar la mesa'}</button>${pen.length ? `<p class="nota">Ojo: ${pen.length === 1 ? 'queda 1 pedido' : `quedan ${pen.length} pedidos`} sin entregar.</p>` : ''}`;
}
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
/* Pasa a ui.edit lo escrito en el formulario, antes de volver a dibujarlo. */
function tomar() { const f = Object.fromEntries(new FormData(hoja.querySelector('form'))); for (const k of ['nombre', 'precio', 'desc', 'cat', 'lugar']) if (k in f) ui.edit[k] = f[k].trim(); return f; }
function sumarOpcion() {
  const n = (tomar().nueva || '').trim(); if (!n) return false;
  if (ui.edit.ops.some(o => o.n.toLowerCase() === n.toLowerCase())) { avisar('Ese ya está en la lista'); return false; }
  ui.edit.ops.push({ n, hay: true }); return true;
}
const cid = () => 'n' + Date.now().toString(36);
const sacar = (d, id) => { for (const c of d.carta) { const i = c.productos.findIndex(p => p.id === id); if (i >= 0) return { c, i, p: c.productos.splice(i, 1)[0] }; } };
/* Recorta la foto al centro y la achica, para que quepa en el equipo. */
async function achicar(archivo) {
  const b = await createImageBitmap(archivo), l = Math.min(b.width, b.height), c = document.createElement('canvas');
  c.width = c.height = 480; c.getContext('2d').drawImage(b, (b.width - l) / 2, (b.height - l) / 2, l, l, 0, 0, 480, 480);
  return c.toDataURL('image/jpeg', .78);
}
const borrarFoto = k => { if (k) localStorage.removeItem(FOTO_LOCAL + k); };
Object.assign(ACC, {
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
  mesa(x) { ui.mesa = x; ui.seguro = null; ui.pedido = null; ui.cuenta = false; ui.vista = 'mesa'; pintarHoja(); hoja.scrollTop = 0; },
  atendida(x) { cambiar(d => d.mesas[x].llama = 0); },
  estado(x) {
    const [n, id, e] = x.split('|'); let ok = false; ui.cuenta = false; ui.seguro = null;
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
  pedido(x) { ui.pedido = x || null; ui.cuenta = false; ui.seguro = null; pintarHoja(); hoja.scrollTop = 0; },
  cuenta() { ui.cuenta = true; ui.seguro = null; pintarHoja(); hoja.scrollTop = 0; },
  /* Un toque marca el paso. Tocar uno ya marcado vuelve atrás. Se ignora el doble toque sin querer. */
  paso(x) {
    if (Date.now() - (ui.toque || 0) < 700) return;
    ui.toque = Date.now();
    const [n, id, e] = x.split('|'), p = leer().mesas[n].pedidos.find(p => p.id === id); if (!p) return;
    ACC.estado(`${n}|${id}|${p.estado === e ? FLUJO[RANGO(p) - 1] : e}`);
  },
  repetir(x) { const [n, id] = x.split('|'), p = leer().mesas[n].pedidos.find(p => p.id === id); if (p) hablar(frase(n, minutos(p.hora), p.estado)); },
  anular(x) { const [n, id] = x.split('|'); if (seguro(id)) cambiar(d => { const p = d.mesas[n].pedidos.find(p => p.id === id); if (p) p.estado = 'anulado'; }); },
  cerrarmesa(x) { if (seguro('m' + x)) { ui.vista = null; cambiar(d => d.mesas[x] = { pedidos: [], llama: 0 }); avisar('Mesa ' + x + ' libre'); } },
  tab(x) { ui.tab = x; ui.vista = null; pintar(); scrollTo(0, 0); }, filtro(x) { ui.filtro = x; ui.vista = null; if (ui.tab !== 'lista') ui.tab = 'mapa'; pintar(); },
  reiniciar() { if (seguro('rei')) { cambiar(d => Object.assign(d, ejemplo())); Object.keys(localStorage).filter(k => k.startsWith(FOTO_LOCAL)).forEach(k => localStorage.removeItem(k)); avisar('Datos de ejemplo cargados'); } },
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
  borrarcat(x) { tomar(); if (seguro('k' + x)) { ui.vista = null; cambiar(d => d.carta = d.carta.filter(c => c.id !== x)); avisar('Categoría eliminada'); } },
  quitarfoto() { tomar(); ui.edit.fotoNueva = ''; pintarHoja(); },
  cambiarclave() { ui.vista = 'clave'; pintarHoja(); },
  salir() { sessionStorage.removeItem(SESION); if (ui.voz) ACC.voz(); ui.vista = null; ui.tab = 'mapa'; pintar(); scrollTo(0, 0); }
});
function mover(x, v) {
  const q = x.split('|')[0];
  cambiar(d => { const L = d.limites; L[q] = Math.min(60, Math.max(1, L[q] + v)); if (L.alto <= L.medio) q === 'alto' ? L.medio = Math.max(1, L.alto - 1) : L.alto = L.medio + 1; if (L.alto <= L.medio) L.alto = L.medio + 1; });
}
Object.assign(FORMAS, {
  guardar() {
    if (hoja.querySelector('#e-o').value.trim() && !sumarOpcion()) return;
    tomar(); const f = ui.edit, v = parseInt(String(f.precio).replace(/\D/g, ''), 10);
    if (!f.nombre) { $('#e-n').focus(); return avisar('Falta el nombre'); }
    if (!(v > 0)) { $('#e-p').focus(); return avisar('Falta el precio'); }
    const antes = f.foto;
    if (f.fotoNueva) { const k = cid(); try { localStorage.setItem(FOTO_LOCAL + k, f.fotoNueva); f.foto = k; } catch (e) { return avisar('No queda espacio para otra foto en este equipo'); } }
    else if (f.fotoNueva === '') f.foto = '';
    if (f.foto !== antes) borrarFoto(antes);
    ui.vista = null;
    cambiar(d => {
      const viejo = f.id && sacar(d, f.id), c = d.carta.find(c => c.id === f.cat) || viejo?.c || d.carta[0];
      const p = { hay: true, pregunta: '', ...viejo?.p, id: f.id || cid(), nombre: f.nombre, precio: v, desc: f.desc, ops: f.ops };
      if (f.foto !== undefined) p.foto = f.foto;
      c.productos.splice(viejo && viejo.c === c ? viejo.i : c.productos.length, 0, p);
    });
    avisar('Guardado: ' + f.nombre);
  },
  guardarcat() {
    tomar(); const f = ui.edit; if (!f.nombre) { $('#k-n').focus(); return avisar('Falta el nombre'); }
    ui.vista = null;
    cambiar(d => { const c = d.carta.find(c => c.id === f.id); if (c) Object.assign(c, { nombre: f.nombre, lugar: f.lugar }); else d.carta.push({ id: cid(), nombre: f.nombre, lugar: f.lugar, productos: [] }); });
    avisar('Categoría guardada');
  },
  async entrar(form) {
    const b = form.querySelector('.btn'), i = form.elements.clave; if (!i.value) { i.focus(); return avisar('Escribe la contraseña'); }
    b.disabled = true;
    const bien = await claveBuena(i.value); b.disabled = false;
    if (!bien) { i.select(); return avisar('Esa contraseña no es'); }
    aviso.classList.remove('ver'); sessionStorage.setItem(SESION, acceso().huella); pintar(); scrollTo(0, 0);
  },
  async nuevaclave(form) {
    const e = form.elements, b = form.querySelector('.btn');
    if (e.nueva.value.length < 8) { e.nueva.focus(); return avisar('La nueva necesita 8 letras o números'); }
    if (e.nueva.value !== e.repite.value) { e.repite.focus(); return avisar('Las dos contraseñas nuevas no son iguales'); }
    b.disabled = true;
    if (!await claveBuena(e.actual.value)) { b.disabled = false; e.actual.select(); return avisar('La contraseña actual no es esa'); }
    const sal = hex(crypto.getRandomValues(new Uint8Array(16))), a = { sal, huella: await huella(e.nueva.value, sal) };
    try { localStorage.setItem(CLAVE_ADMIN, JSON.stringify(a)); } catch (x) { b.disabled = false; return avisar('Este equipo no dejó guardar el cambio'); }
    sessionStorage.setItem(SESION, a.huella); ui.vista = null; pintarHoja(); avisar('Contraseña cambiada');
  }
});
document.addEventListener('change', async e => {
  if ('ver' in e.target.dataset) e.target.form.querySelectorAll('.campo').forEach(c => c.type = e.target.checked ? 'text' : 'password');
  if (e.target.id === 'e-f' && e.target.files[0]) {
    try { const f = await achicar(e.target.files[0]); tomar(); ui.edit.fotoNueva = f; pintarHoja(); } catch (x) { avisar('No pude abrir esa foto. Prueba con otra'); }
  }
});
addEventListener('storage', () => { if (dentro() && ui.voz) vigilar(); });
setInterval(() => { if (document.hidden && !ui.voz) return; pintar(); if (ui.voz && dentro()) vigilar(); }, 1000);
pintar();
