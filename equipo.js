'use strict';
/* Garzones, reparto de entregas y pagos. Lo usan el panel (admin/) y la app del garzón (garzon/).
   Lo que puede hacer cada uno lo decide la base de datos según su pase, no esta página. */
const GARZON = ROL === 'garzon';
const MEDIOS = { efectivo: 'Efectivo', debito: 'Débito', credito: 'Crédito', transferencia: 'Transferencia' };
const turnoAbierto = d => !!d.turno && d.turno.vence > ahora();
const activos = d => turnoAbierto(d) ? (d.garzones || []).filter(g => g.activo) : [];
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

/* ---------- pestaña Garzones del panel ----------
   El QR del turno lleva el código detrás del #, que nunca viaja al servidor de la página. */
const enlaceGarzon = () => /^(localhost|127\.)/.test(location.hostname) ? PUBLICA + 'garzon/' : new URL(RAIZ + 'garzon/', location.href.split(/[?#]/)[0]).href;
const enPartes = c => c.slice(0, 4) + ' ' + c.slice(4);
function hastaCuando(ms) {
  const dia = t => new Date(t).toDateString(), cuando = dia(ms) === dia(ahora()) ? 'hoy' : dia(ms) === dia(ahora() + 864e5) ? 'mañana' : 'el ' + new Date(ms).toLocaleDateString('es-CL');
  return `${cuando} a las ${reloj(ms)}`;
}
function vGarzones(d) {
  if (!turnoAbierto(d)) return '<div class="ed aj"><section><h2>El turno de hoy no está abierto</h2><p>Al abrirlo aparece un QR nuevo. Cada garzón lo escanea con su app y queda autorizado para trabajar hasta las 8:00 de la mañana. El QR de ayer ya no sirve.</p>' + (ui.pagos?.length && !ui.abriendo ? '<p><b>Al abrirlo, los pagos y propinas empiezan de cero.</b> Revisa antes el reparto en Pagos y propinas.</p>' : '') + `<button class="btn ancho" data-a="abrirturno" ${ui.abriendo ? 'disabled' : ''}>${ui.abriendo ? 'Preparando el QR…' : 'Abrir el turno de hoy'}</button></section></div>`;
  const q = qrcode(0, 'M'); q.addData(enlaceGarzon() + '#turno=' + d.turno.codigo); q.make();
  const { lista, total } = conPorcentaje(d), l = lista.filter(g => g.activo), enlace = enlaceGarzon() + '#turno=' + d.turno.codigo;
  return `<div class="ed aj"><section><h2>QR del turno de hoy</h2><p>Muéstraselo a cada garzón para que lo escanee. Sirve hasta ${hastaCuando(d.turno.vence)}.</p><div class="qrg">${q.createSvgTag({ cellSize: 4, margin: 12, scalable: true })}</div><p>¿No le funciona la cámara? Mándale el acceso. Entra tocando el enlace, sin escanear.</p><div class="pila"><a class="btn ancho" href="https://wa.me/?text=${encodeURIComponent('Entre Cristales, tu acceso de hoy a la app del garzón: ' + enlace)}" target="_blank" rel="noopener">Enviar acceso por WhatsApp</a><button class="btn sec ancho" data-a="copiaacceso" data-x="${enlace}">Copiar el enlace</button></div><p class="ocod">O que escriba este código:</p><p class="codigo">${enPartes(d.turno.codigo)}</p>
  <button class="lnk" data-a="cambiaqr">${ui.seguro === 'qr' ? 'Toca otra vez para cambiarlo' : 'Cambiar el QR'}</button></section>
  <section><h2>Autorizados hoy: ${l.length}</h2>${l.length ? `<p>${total ? 'Porcentaje de las entregas de este turno. Arriba, quien lleva menos.' : 'Todavía no hay entregas en este turno.'}</p><div class="reparto">${l.map(g => `<div class="gb">${barra(g)}<button class="lnk" data-a="quitagarzon" data-x="${g.id}">${ui.seguro === 'g' + g.id ? 'Toca otra vez para confirmar' : 'Sacar del turno'}</button></div>`).join('')}</div><p>Si sacas a alguien, el QR cambia solo y los demás siguen trabajando.</p>` : '<p>Nadie todavía. Aparecen solos cuando escanean el QR.</p>'}</section>
  <section><button class="btn sec ancho" data-a="nuevogarzon">Agregar a alguien sin teléfono</button></section></div>`;
}

/* Al entrar a Garzones el QR del día ya aparece hecho. Si quedan pagos del turno anterior no se abre solo,
   porque abrir un turno empieza la cuenta de cero y se perdería de vista el reparto de propinas. */
async function qrListo() {
  if (GARZON || turnoAbierto(leer()) || ui.abriendo) return;
  try { ui.pagos = await rpc('ver_pagos', { p_token: pase() }); ui.pagosV = leer().version; } catch (e) { return; }
  if (ui.tab !== 'garzones' || turnoAbierto(leer())) return;
  if (ui.pagos.length) pintar(); else ACC.abrirturno();
}

/* ---------- propinas ----------
   Se juntan todas y se reparten en partes iguales o según las mesas atendidas, que son las cuentas cobradas de cada uno.
   Va de a $10, y lo que sobra se da a quien quedó más lejos de su parte exacta: la suma siempre calza con el total. */
const MODO = 'entre-cristales-propinas';
const modoPropinas = () => localStorage.getItem(MODO) === 'mesas' ? 'mesas' : 'iguales';
function repartir(d, pagos, modo) {
  const g = new Map((d.garzones || []).map(x => [x.nombre, { nombre: x.nombre, mesas: 0, junto: 0 }]));
  let sin = 0, pozo = 0;
  for (const p of pagos) {
    pozo += p.propina; if (!p.garzon) { sin++; continue; }
    if (!g.has(p.garzon)) g.set(p.garzon, { nombre: p.garzon, mesas: 0, junto: 0 });
    const x = g.get(p.garzon); x.mesas++; x.junto += p.propina;
  }
  const lista = [...g.values()], peso = x => modo === 'mesas' ? x.mesas : 1, suma = lista.reduce((a, x) => a + peso(x), 0), partes = Math.round(pozo / 10);
  if (suma) {
    lista.forEach(x => { const e = partes * peso(x) / suma; x.n = Math.floor(e); x.resto = e - x.n; x.pct = peso(x) * 100 / suma; });
    let falta = partes - lista.reduce((a, x) => a + x.n, 0);
    [...lista].sort((a, b) => b.resto - a.resto || b.mesas - a.mesas || a.nombre.localeCompare(b.nombre)).forEach(x => { if (falta > 0 && peso(x)) { x.n++; falta--; } });
    lista.forEach(x => x.toca = x.n * 10);
  }
  return { pozo, sin, suma, lista: lista.sort((a, b) => (b.toca || 0) - (a.toca || 0) || b.mesas - a.mesas || a.nombre.localeCompare(b.nombre)) };
}
function vPropinas(d, l) {
  const modo = modoPropinas(), r = repartir(d, l, modo), pc = n => String(Math.round(n * 10) / 10).replace('.', ',') + '%';
  return `<section class="prop"><div class="fp gr"><span>Total de propinas</span><b>${pesos(r.pozo)}</b></div>
  <h2>¿Cómo se reparten?</h2><div class="opc">${[['iguales', 'Partes iguales'], ['mesas', 'Según mesas atendidas']].map(([k, t]) => `<button data-a="modoprop" data-x="${k}" aria-pressed="${modo === k}"><span>${t}</span></button>`).join('')}</div>
  ${!r.lista.length ? '<p>Todavía no hay garzones en este turno.</p>' : !r.suma ? '<p>Ninguna cuenta cobrada tiene garzón asignado. Usa partes iguales.</p>' : `<div class="reparto">${r.lista.map(x => `<div class="gb"><span class="bn">${esc(x.nombre)}</span><b>${pesos(x.toca)}</b><span class="riel"><i style="width:${x.pct}%"></i></span><small>${pc(x.pct)} del total. Atendió ${cuantas(x.mesas, 'mesa', 'mesas')} y le dejaron ${pesos(x.junto)}</small></div>`).join('')}</div>`}
  ${r.sin ? `<p>${r.sin === 1 ? 'Hay 1 mesa cobrada' : `Hay ${r.sin} mesas cobradas`} sin garzón. Su propina está en el total y se reparte entre todos.</p>` : ''}</section>`;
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
  return `<div class="ed aj"><section>${fila('Ventas', s(l, 'total'), 'gr')}${Object.entries(MEDIOS).map(([k, t]) => [t, l.filter(p => p.medio === k)]).filter(x => x[1].length).map(([t, x]) => fila(t + ', con propina', s(x, 'total') + s(x, 'propina'))).join('')}</section>
  ${vPropinas(d, l)}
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
  escaner() {
    return tit('Escanea el QR de hoy') + `<p class="nota">Apunta al QR que te muestra el administrador.</p><div class="visor"><video playsinline muted autoplay></video></div><p class="nota">Si el teléfono pregunta por la cámara, toca Permitir.</p><button type="button" class="btn sec ancho" data-a="sincamara">No se ve la cámara</button>`;
  },
  nuevogarzon() { return tit('Agregar garzón') + '<form data-f="nuevogarzon" novalidate><label class="et" for="ng">Nombre</label><input class="campo" id="ng" name="nombre" maxlength="24" autocomplete="off"><p class="nota">Podrás asignarle mesas. La entrega y el pago los marcas tú desde el panel.</p><button class="btn ancho">Agregar</button></form>'; },
  nombre(d) { return tit('Cambiar mi nombre') + `<form data-f="nombre" novalidate><label class="et" for="mn">Tu nombre</label><input class="campo" id="mn" name="nombre" maxlength="24" autocomplete="off" value="${esc(d.yo?.nombre || '')}"><button class="btn ancho">Guardar</button></form>`; }
});

/* ---------- autorización del día, en la app del garzón ---------- */
const QUIEN = 'entre-cristales-garzon-nombre';
const quienSoy = () => localStorage.getItem(QUIEN) || '';
const limpiarCodigo = t => String(t).toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
/* Acepta el enlace del QR. Cualquier otro QR, como el de una mesa, no sirve. */
const codigoDe = t => { const m = /#turno=([0-9A-Za-z]{8})$/.exec(String(t).trim()); return m ? m[1].toUpperCase() : ''; };
function vAutorizar() {
  const nombre = quienSoy(), campo = `<label class="et" for="g-n">Tu nombre</label><input class="campo" id="g-n" name="nombre" maxlength="24" autocomplete="given-name" value="${esc(nombre)}">`;
  if (ui.codigo) return `<form data-f="entrargarzon" novalidate><p>Listo, leímos el QR de hoy.</p>${campo}<button class="btn ancho">Entrar</button></form>`;
  return `<form data-f="entrargarzon" novalidate><p>Cada día, escanea el QR que te muestra el administrador para poder trabajar.</p>${campo}${ui.escribe
    ? '<label class="et" for="g-c">Código de hoy</label><input class="campo codigo" id="g-c" name="clave" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn ancho">Entrar</button><button type="button" class="lnk" data-a="escanear">Mejor escanear el QR</button>'
    : ui.sincam ? `<p class="sincam" role="alert">${esc(ui.sincam)}</p><label class="btn ancho" for="g-f">Tomar una foto del QR</label><input type="file" id="g-f" accept="image/*" capture="environment"><button type="button" class="lnk" data-a="escanear">Probar la cámara otra vez</button><button type="button" class="lnk" data-a="escribir">Escribir el código</button>`
    : '<button class="btn ancho">Escanear el QR de hoy</button><button type="button" class="lnk" data-a="escribir">Escribir el código</button>'}</form>`;
}
async function autorizar(codigo) {
  if (ui.entrando) return; ui.entrando = true; let r = null;
  try { r = await rpc('entrar_garzon', { p_clave: codigo, p_nombre: quienSoy() }); } catch (x) { }
  ui.entrando = false;
  if (r?.token) { ui.codigo = null; ui.escribe = false; ui.vista = null; aviso.classList.remove('ver'); abrirSesion(r.token, true); pintar(); scrollTo(0, 0); return consultar(); }
  /* Sin internet se guarda el código leído, para reintentar con un toque. */
  ui.codigo = r ? null : codigo; ui.vista = null; pintar();
  avisar(r ? ERRORES[r.error] : 'No hay conexión. Revisa el internet y toca Entrar');
}
let camara = null, intento = 0;
function lector() {
  if (window.jsQR) return Promise.resolve();
  return new Promise((si, no) => { const s = document.createElement('script'); s.src = RAIZ + 'jsqr.js'; s.onload = si; s.onerror = () => { s.remove(); no(); }; document.head.append(s); });
}
if (GARZON) addEventListener('load', () => lector().catch(() => { }));
function soltarCamara() { intento++; camara?.getTracks().forEach(x => x.stop()); camara = null; }
/* Sin cámara en vivo queda a la vista la foto del QR, que usa la cámara propia del teléfono y no necesita permiso. */
function sinCamara(t) { soltarCamara(); ui.vista = null; ui.escribe = false; ui.sincam = t; pintar(); }
/* Con el código leído se entra al tiro; si falta el nombre, se pide después. */
function leido(c) { soltarCamara(); navigator.vibrate?.(80); ui.vista = null; ui.sincam = null; if (quienSoy().length > 1) { pintar(); return autorizar(c); } ui.codigo = c; pintar(); app.querySelector('#g-n')?.focus(); }
async function escanear() {
  soltarCamara(); const yo = intento, sigue = () => intento === yo && ui.vista === 'escaner';
  ui.vista = 'escaner'; ui.escribe = false; pintar();
  let s;
  try {
    const pedir = video => navigator.mediaDevices.getUserMedia({ video });
    try { s = await pedir({ facingMode: 'environment', width: { ideal: 1280 } }); } catch (e) { if (e.name === 'NotAllowedError' || !navigator.mediaDevices) throw e; s = await pedir(true); }
  } catch (e) { if (sigue()) sinCamara(e.name === 'NotAllowedError' ? 'La cámara está bloqueada en este teléfono. Usa una foto: no necesita permiso.' : 'Aquí no se puede abrir la cámara en vivo. Usa una foto.'); return; }
  if (!sigue()) return s.getTracks().forEach(x => x.stop());
  camara = s;
  try { await lector(); } catch (e) { if (sigue()) sinCamara('No hay conexión. Revisa el internet y prueba de nuevo.'); return; }
  const v = hoja.querySelector('video'); if (!sigue() || !v) { if (intento === yo) soltarCamara(); return; }
  v.srcObject = s; await v.play().catch(() => { });
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); let ajeno = 0;
  while (sigue() && v.isConnected) {
    if (v.videoWidth) {
      const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * k; c.height = v.videoHeight * k;
      x.drawImage(v, 0, 0, c.width, c.height);
      const q = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }), codigo = q && codigoDe(q.data);
      if (codigo) return leido(codigo);
      if (q?.data && Date.now() - ajeno > 4000) { ajeno = Date.now(); avisar('Ese no es el QR del turno'); }
    }
    await pausa(150);
  }
  if (intento === yo) soltarCamara();
}
/* Lee el QR de una foto, probando varios tamaños porque de muy cerca o muy lejos cambia cuál resulta. */
async function leerFoto(archivo) {
  avisar('Leyendo la foto…'); let otro = false;
  try {
    await lector(); const b = await createImageBitmap(archivo), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    for (const lado of [900, 500, 1500, 2200]) {
      const k = Math.min(1, lado / Math.max(b.width, b.height)); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); x.drawImage(b, 0, 0, c.width, c.height);
      const q = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height), codigo = q && codigoDe(q.data);
      if (codigo) return leido(codigo); if (q?.data) otro = true;
    }
  } catch (e) { return avisar('No pudimos leer la foto. Prueba con otra'); }
  avisar(otro ? 'Ese no es el QR del turno' : 'No se ve el QR en la foto. Acércate y toma otra');
}
document.addEventListener('change', e => { if (e.target.id === 'g-f' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; leerFoto(f); } });
/* Si escanean con la cámara del teléfono, el código llega en el enlace. */
function codigoDelEnlace() {
  const c = GARZON && codigoDe(location.hash); if (!c) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (dentro()) return; ui.codigo = c; pintar(); if (quienSoy()) autorizar(c);
}
addEventListener('hashchange', codigoDelEnlace);
addEventListener('DOMContentLoaded', codigoDelEnlace);
document.addEventListener('input', e => { if (e.target.id === 'g-n') localStorage.setItem(QUIEN, e.target.value.trim().replace(/\s+/g, ' ')); });

const ERRORES = { espera: 'Demasiados intentos. Espera 10 minutos', codigo: 'Ese código no es el de hoy. Pide el QR al administrador', sinturno: 'El administrador todavía no abre el turno de hoy', nombre: 'Escribe tu nombre', ocupado: 'Ese nombre ya lo usa otra persona' };
Object.assign(ACC, {
  asignar() { ui.asigna = !ui.asigna; pintarHoja(); },
  asigna(x) { const [n, id] = x.split('|'); ui.asigna = false; cambiar(d => { d.mesas[n].garzon = id; }, 'asignar', { p_mesa: +n, p_garzon: id }); avisar(`Mesa ${n} para ${nombreDe(leer(), id)}`); },
  escanear() { ui.sincam = null; escanear(); },
  sincamara() { sinCamara('Toma una foto del QR con la cámara del teléfono.'); },
  escribir() { soltarCamara(); ui.vista = null; ui.escribe = true; pintar(); app.querySelector('#g-c')?.focus(); },
  abrirturno() { if (ui.abriendo) return; ui.abriendo = true; cambiar(() => { }, 'abrir_turno', {}).then(b => { ui.abriendo = false; pintar(); if (b) avisar('QR de hoy listo'); }); },
  async copiaacceso(x) { try { await navigator.clipboard.writeText(x); avisar('Enlace copiado'); } catch (e) { avisar('No se pudo copiar. Usa el botón de WhatsApp'); } },
  modoprop(x) { localStorage.setItem(MODO, x); pintar(); },
  cambiaqr() { if (seguro('qr')) cambiar(() => { }, 'abrir_turno', {}).then(b => b && avisar('QR cambiado. El anterior ya no sirve')); },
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
  nuevogarzon(form) {
    const v = form.elements.nombre.value.trim(); if (v.length < 2) { form.elements.nombre.focus(); return avisar('Escribe su nombre'); }
    ui.vista = null; pintarHoja(); cambiar(() => { }, 'sumar_garzon', { p_nombre: v }).then(b => b && avisar('Agregado: ' + v));
  },
  async nombre(form) {
    const v = form.elements.nombre.value.trim(); if (v.length < 2) { form.elements.nombre.focus(); return avisar('Escribe tu nombre'); }
    let r = null; const bien = await enCola(async () => { const o = ++orden; r = await insistir('cambiar_nombre', { p_nombre: v }); if (!r.error) adoptar(r, o); });
    if (!bien) return; if (r.error) return avisar(ERRORES[r.error]); localStorage.setItem(QUIEN, v); ui.vista = null; pintar(); avisar('Nombre cambiado');
  },
  entrargarzon(form) {
    const e = form.elements;
    if (!ui.codigo && !e.clave) return ui.sincam ? 0 : escanear();
    if (quienSoy().length < 2) { e.nombre.focus(); return avisar('Escribe tu nombre'); }
    if (ui.codigo) return autorizar(ui.codigo);
    const c = limpiarCodigo(e.clave.value); if (c.length < 8) { e.clave.focus(); return avisar('El código tiene 8 letras y números'); }
    autorizar(c);
  }
});
