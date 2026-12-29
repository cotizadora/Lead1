'use strict';
/* Panel del local y app del garzón: la misma base, y cada uno ve lo suyo según ROL. Pide clave antes de mostrar nada. */
Object.assign(ui, { filtro: 'todo', tab: 'mapa', forma: null, voz: false });

/* ---------- acceso ----------
   La contraseña la revisa la base de datos. Aquí solo queda el pase que entrega al entrar. */
const SESION = GARZON ? 'entre-cristales-garzon' : 'entre-cristales-sesion';
const pase = () => sessionStorage.getItem(SESION) || localStorage.getItem(SESION);
const dentro = () => !!pase();
function abrirSesion(t, queda) { sessionStorage.setItem(SESION, t); if (queda) localStorage.setItem(SESION, t); }
function cerrarSesion() {
  sessionStorage.removeItem(SESION); localStorage.removeItem(SESION); localStorage.removeItem(CLAVE); memoria = null;
  if (ui.voz) ACC.voz(); mias = null; ui.pagos = null; ui.pagosV = null; ui.vista = null; ui.tab = 'mapa'; pintar(); scrollTo(0, 0);
}

/* ---------- al día con la base ----------
   Cada cambio se ve al tiro en pantalla y se manda en orden. Si no se pudo guardar, se avisa y se vuelve a lo real. */
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function insistir(fn, datos) {
  for (let i = 0; ; i++) try { return await rpc(fn, { p_token: pase(), ...datos }); } catch (e) { if (e.message !== 'red' || i === 2) throw e; await pausa(800); }
}
function enCola(f) {
  enCurso++;
  const t = cola.then(f).then(() => { conexion(true); return true; }, e => {
    if (e.message === 'sesion') { if (dentro()) { cerrarSesion(); avisar('La sesión terminó. Entra de nuevo'); } }
    else { if (e.message === 'ajena') avisar('Esa mesa ya no está a tu nombre'); else { conexion(false); avisar('No se guardó. Revisa el internet y hazlo de nuevo'); } Object.assign(leer(), { version: -1, cartaVersion: null }); }
    return false;
  }).then(bien => { enCurso--; pintar(); if (!bien) consultar(); return bien; });
  cola = t; return t;
}
/* Si hay más cambios en la cola, se espera la respuesta del último para no mostrar uno anterior. */
const adoptar = (r, o) => { if (enCurso === 1) recibir(r, o); };
function cambiar(f, fn, datos) {
  f(leer()); guardar(memoria); pintar();
  return enCola(async () => { const o = ++orden; adoptar(await insistir(fn, { p_carta: leer().cartaVersion, ...datos }), o); });
}
/* La carta se guarda completa. Si otro equipo la cambió antes, el cambio se repite sobre la nueva. */
const porGuardar = [];
function cambiarCarta(f) {
  porGuardar.push(f);
  f(leer()); guardar(memoria); pintar();
  return enCola(async () => {
    for (let i = 0; i < 6; i++) {
      const d = leer(), o = ++orden, r = await insistir('guardar_carta', { p_base: d.cartaVersion, p_carta: d.carta });
      if (!r.error) { d.cartaVersion = r.carta_version; return adoptar(r, o); }
      if (r.error !== 'cambio') break;
      recibir(r, o); porGuardar.forEach(g => g(leer()));
    }
    throw new Error('red');
  }).finally(() => porGuardar.splice(porGuardar.indexOf(f), 1));
}
let consultando = false;
async function consultar() {
  if (!dentro() || consultando || enCurso || (document.hidden && !ui.voz)) return;
  consultando = true; const d = leer(), o = ++orden, primera = d.version === null;
  try {
    const r = GARZON ? await rpc('panel_garzon', { p_token: pase(), p_version: d.version }) : await rpc('panel', { p_token: pase(), p_version: d.version, p_carta: d.cartaVersion });
    if (!enCurso && dentro()) { if (r.mesas) recibir(r, o); if (primera && ui.voz) vigilar(true); }
    conexion(true); pintar();
  } catch (e) { if (e.message !== 'sesion') conexion(false); else if (dentro()) { cerrarSesion(); avisar('La sesión terminó. Entra de nuevo'); } }
  consultando = false;
}

/* ---------- instalación ----------
   Solo se ofrece si el navegador confirma que se puede y que aún no está instalada. En iPhone
   no existe ese aviso, así que ahí se explican los pasos. */
const INSTALADA = GARZON ? 'entre-cristales-garzon-instalada' : 'entre-cristales-instalada';
let instalador = null, yaEsta = localStorage.getItem(INSTALADA) === '1';
const comoApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const puedeInstalar = () => !comoApp() && !yaEsta && (!!instalador || esIPhone);
function recordarInstalada() { yaEsta = true; localStorage.setItem(INSTALADA, '1'); }
if (comoApp()) recordarInstalada();
/* Si el navegador vuelve a ofrecerla es porque la desinstalaron. */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalador = e; yaEsta = false; localStorage.removeItem(INSTALADA); pintar(); });
addEventListener('appinstalled', () => { instalador = null; recordarInstalada(); pintar(); avisar('Instalada. Búscala con su ícono'); });
navigator.getInstalledRelatedApps?.().then(l => { if (l.length) { instalador = null; recordarInstalada(); pintar(); } }).catch(() => { });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
navigator.storage?.persist?.().catch(() => { });
const campoClave = (id, nombre, texto, auto) => `<label class="et" for="${id}">${texto}</label><input class="campo" type="password" id="${id}" name="${nombre}" autocomplete="${auto}" autocapitalize="none" spellcheck="false" maxlength="60">`;
const verClave = '<label class="op"><input type="checkbox" data-ver>Mostrar lo que escribo</label>';
function vEntrada() {
  if (GARZON) return `<div class="entrada"><img src="${RAIZ}img/emblema.webp" width="560" height="571" alt="Entre Cristales Bar"><h1>App del garzón</h1><form data-f="entrargarzon" novalidate><label class="et" for="g-n">Tu nombre</label><input class="campo" id="g-n" name="nombre" maxlength="24" autocomplete="given-name">${campoClave('g-c', 'clave', 'Clave de garzones', 'current-password')}${verClave}<button class="btn ancho">Entrar</button></form>${puedeInstalar() ? '<button class="btn sec ancho" data-a="instalar">Instalar en este teléfono</button>' : ''}</div>`;
  return `<div class="entrada"><img src="${RAIZ}img/emblema.webp" width="560" height="571" alt="Entre Cristales Bar"><h1>Panel del local</h1><form data-f="entrar" novalidate><input type="text" name="usuario" value="administrador" autocomplete="username" hidden>${campoClave('c-e', 'clave', 'Contraseña', 'current-password')}${verClave}<label class="op"><input type="checkbox" name="queda">No volver a pedirla en este equipo</label><button class="btn ancho">Entrar</button></form>${puedeInstalar() ? '<button class="btn sec ancho" data-a="instalar">Instalar en este equipo</button>' : ''}</div>`;
}

/* ---------- vistas ---------- */
const TABS = GARZON ? [['mapa', 'Mis mesas'], ['reparto', 'Entregas de cada uno']] : [['mapa', 'Mesas'], ['lista', 'Pedidos con detalle'], ['garzones', 'Garzones'], ['pagos', 'Pagos del turno'], ['carta', 'Productos y stock'], ['alertas', 'Tiempos y voz'], ['qr', 'QR para las mesas'], ['reinicio', 'Reiniciar mesas']];
const LUGARES = { todo: 'Cocina y barra', cocina: 'Solo cocina', barra: 'Solo barra' };
const menuPanel = () => `<nav class="lado" aria-label="Menú del panel">${TABS.map(([id, t]) => `<button data-a="tab" data-x="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${t}</button>`).join('')}${GARZON ? `<p>Este teléfono</p>${puedeInstalar() ? '<button class="insta" data-a="instalar">Instalar en este teléfono</button>' : ''}<button data-a="voz">${ui.voz ? 'Apagar la voz' : 'Activar avisos con voz'}</button><button data-a="cambianombre">Cambiar mi nombre</button><button data-a="salir">Cerrar sesión</button></nav>` : `
  <p>Ver pedidos de</p>${Object.entries(LUGARES).map(([f, t]) => `<button data-a="filtro" data-x="${f}" aria-pressed="${ui.filtro === f}">${t}</button>`).join('')}
  <p>Este equipo</p>${puedeInstalar() ? '<button class="insta" data-a="instalar">Instalar en este equipo</button>' : ''}<button data-a="cambiarclave">Cambiar contraseña</button><button data-a="salir">Cerrar sesión</button></nav>`}`;
function vPanel(d) {
  const V = { mapa: vMapa, lista: vLista, carta: vCarta, alertas: vAlertas, qr: vQR, reinicio: vReinicio, garzones: vGarzones, pagos: vPagos, reparto: vReparto };
  return `<div class="pan"><aside class="noimp"><img src="${RAIZ}img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar">${menuPanel()}</aside>
  <div class="zona"><header class="top noimp"><img src="${RAIZ}img/logo.webp" width="900" height="199" alt="Entre Cristales Restobar"><button class="btn sec" data-a="menu">Menú</button></header>
  ${ui.tab === 'mapa' ? '' : `<h1 class="noimp">${TABS.find(t => t[0] === ui.tab)[1]}</h1>`}${ui.tab === 'mapa' || ui.tab === 'lista' ? vAvisos() : ''}${d.version === null && ui.tab !== 'qr' ? '<p class="vacia">Cargando las mesas…</p>' : V[ui.tab](d)}</div></div>`;
}

const mesasDe = d => Object.entries(d.mesas).map(([n, m]) => ({ n, m, s: situacion(d, m, ui.filtro) }));
/* Solo aparece lo que la persona tiene que hacer o saber: instalar, activar la voz, o que hay un filtro puesto. */
function vAvisos() {
  return `${puedeInstalar() && !ui.luego ? `<div class="franja"><button class="btn" data-a="instalar">Instalar en este ${GARZON ? 'teléfono' : 'equipo'}</button><button class="lnk" data-a="luego">Ahora no</button></div>` : ''}
  ${ui.voz ? '' : '<button class="btn voz" data-a="voz">Activar avisos con voz</button>'}
  ${ui.filtro === 'todo' ? '' : `<div class="franja filtro"><b>Estás viendo ${LUGARES[ui.filtro].toLowerCase()}</b><button class="lnk" data-a="filtro" data-x="todo">Ver todo</button></div>`}`;
}
/* Lo que cada teléfono de la mesa tiene elegido y todavía no pide. Sin señales en 15 minutos, no cuenta. */
const eligiendo = m => (m.eligiendo || []).filter(e => ahora() - e.hora < 15 * MIN).flatMap(e => e.items).filter(i => ui.filtro === 'todo' || i.lugar === ui.filtro);
/* De lo urgente a lo tranquilo. Cada mesa aparece una sola vez. */
function vMapa(d) {
  if (GARZON) return vMias(d);
  const ms = mesasDe(d), desde = x => Math.min(x.s.p?.hora ?? Infinity, x.m.llama || Infinity);
  const hacer = ms.filter(x => x.s.p || x.m.llama).sort((a, b) => desde(a) - desde(b)), elige = ms.filter(x => !hacer.includes(x) && eligiendo(x.m).length), resto = ms.filter(x => !hacer.includes(x) && !elige.includes(x));
  const con = resto.filter(x => vivos(x.m).length), libres = resto.filter(x => !vivos(x.m).length), tarde = hacer.filter(x => x.s.nivel === 'alto').length;
  const chicas = l => `<div class="chicas">${l.map(x => `<button class="m ${vivos(x.m).length ? 'servida' : 'libre'}" data-a="mesa" data-x="${x.n}" aria-label="Mesa ${x.n}">${x.n}</button>`).join('')}</div>`;
  return `<section class="gm"><h1>${hacer.length ? 'Por atender: ' + hacer.length : 'Todo al día'}</h1>${tarde ? `<p class="tarde">${tarde === 1 ? '1 mesa atrasada' : tarde + ' mesas atrasadas'}</p>` : hacer.length ? '' : '<p>Los pedidos nuevos aparecen aquí solos.</p>'}
  ${hacer.length ? `<div class="mapa">${hacer.map(({ n, m, s }) => `<button class="m ${s.p ? s.nivel : 'sola'}" data-a="mesa" data-x="${n}"><span class="nm">Mesa ${n}</span>${s.p ? `<span class="mi">${s.min}<small> min</small></span><span class="ni">${ESTADOS[s.p.estado]}</span><span class="hr">Pidió ${reloj(s.p.hora)}</span>` : ''}${activos(d).length ? `<span class="hr quien">${m.garzon ? esc(nombreDe(d, m.garzon)) : 'Sin garzón'}</span>` : ''}${m.llama ? '<span class="et2">Te llama</span>' : ''}${eligiendo(m).length ? '<span class="et2">Elige más</span>' : ''}</button>`).join('')}</div>` : ''}</section>
  ${elige.length ? `<section class="gm"><h2>Eligiendo, aún no piden: ${elige.length}</h2><div class="eligen">${elige.map(({ n, m }) => `<button class="m elige" data-a="mesa" data-x="${n}"><b>Mesa ${n}</b><span>${esc(resumen(eligiendo(m)))}</span></button>`).join('')}</div></section>` : ''}
  ${con.length ? `<section class="gm"><h2>Servidas, falta cobrar: ${con.length}</h2>${chicas(con)}</section>` : ''}
  ${libres.length ? `<section class="gm"><h2>Libres: ${libres.length}</h2>${chicas(libres)}</section>` : ''}`;
}
/* App del garzón: solo sus mesas. Primero lo que ya está listo para llevar. */
function vMias(d) {
  const ms = mesasDe(d), va = x => (x.m.llama ? 0 : x.s.pen.some(p => p.estado === 'lista') ? 1 : 2), desde = x => Math.min(x.s.p?.hora ?? Infinity, x.m.llama || Infinity);
  const hacer = ms.filter(x => x.s.p || x.m.llama).sort((a, b) => va(a) - va(b) || desde(a) - desde(b)), otras = ms.filter(x => !hacer.includes(x)), cobrar = otras.filter(x => totalMesa(x.m)), resto = otras.filter(x => !totalMesa(x.m));
  const { total, lista } = conPorcentaje(d), yo = lista.find(g => g.id === d.yo?.id);
  return `<section class="gm"><h1>${esc(d.yo?.nombre || '')}</h1><button class="mio" data-a="tab" data-x="reparto"><span>${total ? `Llevas ${yo?.entregas || 0} de ${cuantas(total, 'entrega', 'entregas')}` : 'Aún no hay entregas'}</span><b>${yo?.pct || 0}%</b></button></section>
  ${ms.length ? '' : '<p class="vacia">No tienes mesas asignadas. Cuando te den una, aparece aquí sola.</p>'}
  ${hacer.length ? `<section class="gm"><h2>Por entregar: ${hacer.length}</h2><div class="mapa">${hacer.map(({ n, m, s }) => { const l = s.pen.some(p => p.estado === 'lista'); return `<button class="m ${s.p ? s.nivel : 'sola'}" data-a="mesa" data-x="${n}"><span class="nm">Mesa ${n}</span>${s.p ? `<span class="mi">${s.min}<small> min</small></span><span class="ni">${l ? 'Lista para llevar' : ESTADOS[s.p.estado]}</span>` : ''}${m.llama ? '<span class="et2">Te llama</span>' : ''}</button>`; }).join('')}</div></section>` : ''}
  ${cobrar.length ? `<section class="gm"><h2>Falta cobrar: ${cobrar.length}</h2><div class="eligen">${cobrar.map(({ n, m }) => `<button class="m elige" data-a="mesa" data-x="${n}"><b>Mesa ${n}</b><span class="der">${pesos(totalMesa(m))}</span></button>`).join('')}</div></section>` : ''}
  ${resto.length ? `<section class="gm"><h2>Todavía no piden</h2><div class="eligen">${resto.map(({ n, m }) => `<button class="m elige" data-a="mesa" data-x="${n}"><b>Mesa ${n}</b><span>${esc(resumen(eligiendo(m)))}</span></button>`).join('')}</div></section>` : ''}`;
}
function vLista(d) {
  const ms = mesasDe(d).filter(x => x.s.p || x.m.llama).sort((a, b) => Math.min(a.s.p?.hora ?? Infinity, a.m.llama || Infinity) - Math.min(b.s.p?.hora ?? Infinity, b.m.llama || Infinity));
  if (!ms.length) return '<p class="vacia">Nadie está esperando.</p>';
  return `<div class="mesas">${ms.map(({ n, m, s }) => `<article class="tk ${s.nivel}"><header><h2>Mesa ${n}</h2><span>${s.p ? s.min + ' min' : NIVEL[s.nivel]}</span></header>
    ${m.llama ? `<button class="llama" data-a="atendida" data-x="${n}">Esta mesa te llama. Tocar cuando vayas</button>` : ''}
    ${s.pen.map(p => `<div class="ped"><p>Pidió a las ${reloj(p.hora)}, hace ${minutos(p.hora)} min</p><p class="dem">${ESTADOS[p.estado]}</p><ul>${p.items.filter(i => ui.filtro === 'todo' || i.lugar === ui.filtro).map(i => `<li><b>${i.cant}</b> ${esc(i.nombre)}${detalle(i) ? `<small>${detalle(i)}</small>` : ''}</li>`).join('')}</ul>
    <button class="btn ${p.estado === 'nuevo' ? '' : 'sec'} ancho" data-a="estado" data-x="${n}|${p.id}|${siguiente(p.estado)}">${MARCAR[siguiente(p.estado)]}</button></div>`).join('')}
    <button class="lnk" data-a="mesa" data-x="${n}">Abrir la mesa</button></article>`).join('')}</div>`;
}
function vAlertas(d) {
  const L = d.limites, prom = d.prom;
  return `<div class="ed aj"><section><h2><i class="punto medio"></i>Se pone amarilla a los</h2><div class="fila2">${cant('medio', '', L.medio)}<span>minutos</span></div></section>
  <section><h2><i class="punto alto"></i>Se pone roja a los</h2><div class="fila2">${cant('alto', '', L.alto)}<span>minutos</span></div><p>Desde ahí la voz avisa cada 5 minutos, hasta que marques entregada.</p></section>
  <section><h2>Avisos con voz: ${ui.voz ? 'encendidos' : 'apagados'}</h2><div class="fila2"><button class="btn ${ui.voz ? 'sec' : ''}" data-a="voz">${ui.voz ? 'Apagar la voz' : 'Encender la voz'}</button><button class="btn sec" data-a="probar">Probar</button></div></section>
  ${prom ? `<section><h2>Entrega promedio: ${prom} min</h2></section>` : ''}</div>`;
}
function vReinicio() {
  const b = (id, a, t, clase) => `<button class="btn ancho ${clase}" data-a="${a}">${ui.seguro === id ? 'Toca otra vez para confirmar' : t}</button>`;
  return `<div class="ed aj"><section><h2>Dejar todas las mesas libres</h2><p>Cierra los pedidos, cuentas y llamados de todas las mesas. Los productos quedan igual. Úsalo al empezar el turno.</p>${b('rm', 'reiniciarmesas', 'Reiniciar las mesas', '')}</section>
  <section><h2>Mostrar cómo funciona</h2><p>Llena las mesas con pedidos inventados para una presentación. Reemplaza los pedidos que haya.</p>${b('re', 'cargarejemplo', 'Cargar pedidos de ejemplo', 'sec')}</section>
  <section><h2>Volver a la carta original</h2><p>Borra los cambios que hiciste en productos, precios y fotos.</p>${b('rc', 'reiniciarcarta', 'Restaurar la carta', 'sec')}</section></div>`;
}

/* Primero las categorías; al tocar una, sus productos. */
function vCarta(d) {
  const k = d.carta.find(c => c.id === ui.cat);
  if (!k) return `<div class="ed"><p>Toca una categoría para cambiar sus productos. El cliente ve los cambios en unos segundos.</p><div class="menu cats">${d.carta.map(c => { const n = c.productos.length, no = c.productos.filter(p => !seVende(p)).length; return `<button data-a="cat" data-x="${c.id}"><span>${esc(c.nombre)}<small>${n === 1 ? '1 producto' : n + ' productos'}${no ? `, ${no === 1 ? '1 agotado' : no + ' agotados'}` : ''}</small></span><b aria-hidden="true">›</b></button>`; }).join('')}</div>
  <div class="grupo pila"><button class="btn sec ancho" data-a="nuevacat">Crear una categoría</button></div></div>`;
  return `<div class="ed"><button class="volver" data-a="cat" data-x=""><span aria-hidden="true">‹</span> Todas las categorías</button><div class="cat"><h2>${esc(k.nombre)}</h2><button class="lnk" data-a="editacat" data-x="${k.id}">Editar categoría</button></div>
  <p class="guia">Toca el producto para editarlo, o el botón de la derecha si se acabó.</p><ul class="lista">${k.productos.map(p => {
    const no = p.ops.filter(o => !o.hay).map(o => o.n);
    return `<li class="${seVende(p) ? '' : 'nohay'}">${mini(p)}<button class="ver" data-a="edita" data-x="${p.id}"><span>${esc(p.nombre)}</span><span class="precio">${pesos(p.precio)}</span>${no.length ? `<em class="falta">No hay: ${esc(no.join(', '))}</em>` : ''}</button><button class="sw" data-a="stock" data-x="${p.id}" aria-label="${esc(p.nombre)}: ${p.hay ? 'hay stock' : 'agotado'}. Cambiar">${p.hay ? 'Hay' : 'Agotado'}</button></li>`;
  }).join('') || '<li><p style="padding:14px 0">Sin productos. El cliente no ve esta categoría.</p></li>'}</ul><div class="grupo pila"><button class="btn ancho" data-a="nuevo" data-x="${k.id}">Agregar producto</button></div></div>`;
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
const titulo = () => (GARZON ? 'Garzón' : 'Panel') + ', Entre Cristales';

/* ---------- hojas ---------- */
Object.assign(HOJAS, {
  menu() { return tit('Menú') + menuPanel(); },
  instalar() { return tit('Instalar en tu iPhone') + '<ol class="guiaios"><li>Abre esta página en Safari.</li><li>Toca el botón <b>Compartir</b>, el cuadrado con una flecha hacia arriba.</li><li>Elige <b>Agregar a inicio</b> y toca <b>Agregar</b>.</li></ol><button type="button" class="btn ancho" data-a="cerrar">Entendido</button>'; },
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
    const n = ui.mesa, m = d.mesas[n];
    if (!m) return `<header class="mcab"><h2>Mesa ${n}</h2></header><div class="mcu"><p class="vacia">Esta mesa ya no está a tu nombre.</p></div><footer class="mpie"><button class="btn sec" data-a="cerrar">Volver a las mesas</button></footer>`;
    const pen = pendientes(m).sort((a, b) => a.hora - b.hora), sig = otraMesa(d, n);
    const fix = ui.corrige && m.pedidos.find(p => p.id === ui.corrige && p.estado === 'entregado'), p = fix || pen.find(p => p.id === ui.pedido) || pen[0], cuenta = ui.cuenta || !p, s = situacion(d, m);
    const nivel = !p || fix ? s.nivel : minutos(p.hora) >= d.limites.alto ? 'alto' : minutos(p.hora) >= d.limites.medio ? 'medio' : 'bien';
    return `<header class="mcab ${nivel}"><h2>Mesa ${n}</h2><b>${fix ? 'Entregada' : p ? minutos(p.hora) + ' min' : eligiendo(m).length ? 'Eligiendo' : NIVEL[s.nivel]}</b></header><div class="mcu">`
    + (m.llama ? `<button class="llama" data-a="atendida" data-x="${n}">Esta mesa te llama<span>Ya fui</span></button>` : '')
    + vAsignar(d, n, m)
    + (cuenta ? vElige(m) + vCuenta(d, n, m, pen) : vComanda(d, n, m, p, fix ? [] : pen) + vElige(m))
    + `</div><footer class="mpie"><button class="btn sec" data-a="cerrar">Volver a las mesas</button>${sig ? `<button class="btn" data-a="mesa" data-x="${sig.n}">Ir a mesa ${sig.n}<small>${sig.s.p ? sig.s.min + ' min' : 'te llama'}</small></button>` : ''}</footer>`;
  },
  clave() {
    return tit('Cambiar contraseña') + `<form data-f="nuevaclave" novalidate><input type="text" name="usuario" value="administrador" autocomplete="username" hidden>${campoClave('c-a', 'actual', 'Contraseña actual', 'current-password')}${campoClave('c-n', 'nueva', 'Contraseña nueva (8 letras o números como mínimo)', 'new-password')}${campoClave('c-r', 'repite', 'Repite la contraseña nueva', 'new-password')}${verClave}
    <p class="nota">Anótala en un lugar seguro. Vale para todos los equipos: los demás tendrán que entrar de nuevo.</p><button class="btn ancho">Guardar contraseña</button></form>`;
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
function vComanda(d, n, m, p, pen) {
  /* Si la mesa tiene garzón, la entrega la marca esa persona en su app. */
  const h = p.marcas || {}, va = RANGO(p), quien = !GARZON && m.garzon ? nombreDe(d, m.garzon) : '';
  return (pen.length > 1 ? `<div class="turnos"><p>Hay ${pen.length} pedidos por entregar</p>${pen.map(o => `<button data-a="pedido" data-x="${o.id}" aria-pressed="${o === p}"><span>Pedido de las ${reloj(o.hora)}</span><b>${minutos(o.hora)} min</b></button>`).join('')}</div>` : '')
  + (p.estado === 'entregado' ? '<p class="nota">Toca la etapa en que va de verdad.</p>' : '')
  + `<ul class="llevar${p.items.length > 3 ? " muchas" : ""}">${p.items.map(i => `<li><b>${i.cant}</b><span>${esc(i.nombre)}${i.op ? `<em>${esc(i.op)}</em>` : ''}${i.nota ? `<mark>${esc(i.nota)}</mark>` : ''}</span></li>`).join('')}</ul>
  <div class="marcar" role="group" aria-label="Avance del pedido">${FLUJO.slice(1).map((e, i) => { const k = i + 1, listo = k <= va, toca = k === va + 1; if (quien && e === 'entregado' && !listo) return `<div class="espera"><i aria-hidden="true"></i><span>Entregada</span><small>La marca ${esc(quien)}</small></div>`; return `<button class="${listo ? 'listo' : toca ? 'toca' : ''}" data-a="paso" data-x="${n}|${p.id}|${e}" aria-pressed="${listo}"><i aria-hidden="true"></i><span>${ESTADOS[e]}</span><small>${listo ? (h[e] ? reloj(h[e]) : '') : toca ? 'Toca aquí' : ''}</small></button>`; }).join('')}</div>
  <button class="vercuenta" data-a="cuenta"><span>Ver la cuenta</span><b>${pesos(totalMesa(m))}</b></button>
  <div class="otras">${quien && va === 3 ? `<button class="lnk" data-a="paso" data-x="${n}|${p.id}|entregado">Marcar entregada desde aquí</button>` : ''}${GARZON ? '' : `<button class="lnk" data-a="repetir" data-x="${n}|${p.id}">Avisar con voz</button><button class="lnk" data-a="anular" data-x="${n}|${p.id}">${ui.seguro === p.id ? 'Toca otra vez para anular' : 'Anular este pedido'}</button>`}</div>`;
}
function vCuenta(d, n, m, pen) {
  const total = totalMesa(m), quien = !GARZON && m.garzon ? nombreDe(d, m.garzon) : '';
  if (!m.pedidos.length) return eligiendo(m).length ? '' : '<p class="vacia">Mesa libre, sin pedidos.</p>';
  return `${pen.length ? '<button class="btn ancho" data-a="pedido" data-x="">Volver al pedido pendiente</button>' : `<p class="vacia">${total ? 'Todo entregado. Falta cobrar.' : 'No queda nada por entregar.'}</p>`}
  <h3>Cuenta de la mesa</h3>${m.pedidos.slice().sort((a, b) => a.hora - b.hora).map(p => `<div class="ronda ${p.estado === 'anulado' ? 'anu' : ''}"><p><span>${reloj(p.hora)}, ${p.estado === 'entregado' ? `<i class="visto" aria-hidden="true">✓</i> entregado en ${Math.floor((p.fin - p.hora) / MIN)} min` : p.estado === 'anulado' ? 'anulado' : 'por entregar'}</span><span>${pesos(suma(p.items))}</span></p>${lineas(p)}</div>${p.estado === 'entregado' ? `<button class="lnk" data-a="corrige" data-x="${p.id}">Corregir la etapa</button>` : p.estado === 'anulado' && !GARZON ? `<button class="lnk" data-a="estado" data-x="${n}|${p.id}|lista">Recuperar este pedido</button>` : ''}`).join('')}
  <div class="total"><span>Total</span><span>${pesos(total)}</span></div>
  ${pen.length ? `<p class="nota">Para cobrar, primero hay que entregar ${pen.length === 1 ? 'el pedido pendiente' : `los ${pen.length} pedidos pendientes`}.</p>` : total ? `${quien ? `<p class="nota">El pago lo registra ${esc(quien)}.</p>` : ''}<button class="btn ancho ${quien ? 'sec' : 'pago'}" data-a="cobrar" data-x="${n}">${quien ? 'Registrar el pago aquí' : 'Cobrar'}</button>` : ''}
  ${GARZON ? '' : `<button class="lnk" data-a="cerrarmesa" data-x="${n}">${ui.seguro === 'm' + n ? 'Toca otra vez: queda libre sin registrar pago' : 'Liberar sin cobrar'}</button>`}`;
}
function vElige(m) {
  const l = eligiendo(m); if (!l.length) return '';
  return `<section class="veli"><h3>Está eligiendo</h3><p>Todavía no lo pide. No lo prepares aún.</p>${lineas({ items: l })}</section>`;
}
let audio;
function campana() { try { audio ??= new AudioContext(); audio.resume(); [880, 1175].forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .18; o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5); }); } catch (e) { } }
/* Pedidos inventados para mostrar cómo funciona el panel. Usa la carta original: por eso revisa que el producto exista. */
function pedidosEjemplo() {
  const it = (id, ...r) => PROD[id] && item(id, ...r), t = ahora(), m = mesasLibres();
  const p = (mesa, min, estado, items, fin) => {
    items = items.filter(Boolean); if (!items.length) return;
    m[mesa].pedidos.push({ id: mesa + '-' + min, hora: t - min * MIN, estado, items, fin: fin ? t - fin * MIN : 0 });
  };
  p(2, 38, 'entregado', [it('p01', 1), it('p13', 3)], 25);
  p(2, 6.2, 'preparando', [it('p13', 2), it('p08', 1)]);
  p(3, 9.6, 'preparando', [it('p04', 1), it('p17', 2)]);
  p(4, 14.3, 'informada', [it('p02', 2, '', 'uno sin mayo'), it('p12', 1, 'Coca-Cola'), it('p34', 1)]);
  p(5, 52, 'entregado', [it('p21', 2), it('p05', 1)], 43);
  p(8, 3.1, 'preparando', [it('p26', 2), it('p07', 1)]);
  p(9, 21.4, 'preparando', [it('p07', 1), it('p29', 2, 'Aperol + tónica')]);
  p(11, 1.2, 'nuevo', [it('p15', 4), it('p06', 1)]);
  p(14, 12.5, 'lista', [it('p01', 1), it('p13', 4)]);
  p(16, 2.4, 'informada', [it('p11', 3), it('p12', 3, 'Sprite')]);
  p(19, 7.3, 'preparando', [it('p32', 2), it('p05', 1)]);
  p(22, 0.5, 'nuevo', [it('p24', 1, 'Margarita simple'), it('p13', 1)]);
  p(23, 31, 'entregado', [it('p03', 2), it('p16', 2)], 19);
  m[5].llama = t - 1 * MIN;
  return m;
}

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
let mias = null;
function vigilar(callado = false) {
  const d = leer();
  if (GARZON) return vigilarMias(d, callado || !mias);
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
/* Al garzón se le avisa lo suyo: mesa nueva, pedido listo para llevar, y si lo llaman. */
function vigilarMias(d, callado) {
  const antes = mias || new Set(); mias = new Set(Object.keys(d.mesas));
  for (const [n, m] of Object.entries(d.mesas)) {
    if (!antes.has(n) && !callado) hablar(`Te asignaron la mesa ${n}.`);
    if (m.llama && llamadas[n] !== m.llama) { llamadas[n] = m.llama; if (!callado) hablar(`La mesa ${n} te llama.`); }
    for (const p of pendientes(m)) {
      if (p.estado !== 'lista') { vistos.delete(p.id); continue; }
      const min = Math.floor(minutos(p.marcas?.lista || p.hora) / 3);
      if (!vistos.has(p.id) || dicho[p.id] !== min) { const otra = vistos.has(p.id); vistos.add(p.id); dicho[p.id] = min; if (!callado) hablar(`Mesa ${n}, pedido listo para llevar.${otra ? ' Está esperando.' : ''}`); }
    }
  }
}
async function pantallaEncendida() { try { if (ui.voz) await navigator.wakeLock?.request('screen'); } catch (e) { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { pantallaEncendida(); consultar(); } });

/* ---------- acciones ---------- */
/* Pasa a ui.edit lo escrito en el formulario, antes de volver a dibujarlo. */
function tomar() { const f = Object.fromEntries(new FormData(hoja.querySelector('form'))); for (const k of ['nombre', 'precio', 'desc', 'cat', 'lugar']) if (k in f) ui.edit[k] = f[k].trim(); return f; }
function sumarOpcion() {
  const n = (tomar().nueva || '').trim(); if (!n) return false;
  if (ui.edit.ops.some(o => o.n.toLowerCase() === n.toLowerCase())) { avisar('Ese ya está en la lista'); return false; }
  ui.edit.ops.push({ n, hay: true }); return true;
}
const cid = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const sacar = (d, id) => { for (const c of d.carta) { const i = c.productos.findIndex(p => p.id === id); if (i >= 0) return { c, i, p: c.productos.splice(i, 1)[0] }; } };
/* Recorta la foto al centro y la achica, para que quepa en el equipo. */
async function achicar(archivo) {
  const b = await createImageBitmap(archivo), l = Math.min(b.width, b.height), c = document.createElement('canvas');
  c.width = c.height = 480; c.getContext('2d').drawImage(b, (b.width - l) / 2, (b.height - l) / 2, l, l, 0, 0, 480, 480);
  return c.toDataURL('image/jpeg', .78);
}
Object.assign(ACC, {
  menu() { ui.vista = 'menu'; pintarHoja(); },
  voz() {
    ui.voz = !ui.voz; pantallaEncendida();
    if (!ui.voz) window.speechSynthesis?.cancel();
    else {
      vigilar(true);
      const tarde = mesasDe(leer()).filter(x => x.s.nivel === 'alto').sort((a, b) => b.s.min - a.s.min);
      hablar('Alertas activadas. ' + (GARZON ? [] : tarde).map(x => frase(x.n, x.s.min, x.s.p.estado)).join(' '));
    }
    pintar();
  },
  probar() { hablar(frase(4, leer().limites.alto)); },
  mesa(x) { ui.mesa = x; ui.seguro = null; ui.pedido = null; ui.cuenta = false; ui.corrige = null; ui.asigna = false; ui.vista = 'mesa'; pintarHoja(); hoja.scrollTop = 0; },
  atendida(x) { cambiar(d => d.mesas[x].llama = 0, 'atendida', { p_mesa: +x }); },
  estado(x) {
    const [n, id, e] = x.split('|'), hay = leer().mesas[n].pedidos.find(p => p.id === id); ui.cuenta = false; ui.corrige = null; ui.pedido = id; ui.seguro = null;
    if (!hay || hay.estado === e) return pintar();
    cambiar(d => {
      const p = d.mesas[n].pedidos.find(p => p.id === id);
      p.marcas ??= {}; FLUJO.slice(FLUJO.indexOf(e)).forEach(k => delete p.marcas[k]);
      if (e !== 'nuevo') p.marcas[e] = ahora();
      p.estado = e; p.fin = e === 'entregado' ? ahora() : 0;
    }, 'marcar', { p_id: id, p_estado: e });
    avisar(`Mesa ${n}: ${ESTADOS[e].toLowerCase()}`);
  },
  pedido(x) { ui.pedido = x || null; ui.corrige = null; ui.cuenta = false; ui.seguro = null; pintarHoja(); hoja.scrollTop = 0; },
  cuenta() { ui.cuenta = true; ui.corrige = null; ui.seguro = null; pintarHoja(); hoja.scrollTop = 0; },
  /* Un toque marca el paso. Tocar uno ya marcado vuelve atrás. Se ignora el doble toque sin querer. */
  paso(x) {
    if (Date.now() - (ui.toque || 0) < 700) return;
    ui.toque = Date.now();
    const [n, id, e] = x.split('|'), p = leer().mesas[n].pedidos.find(p => p.id === id); if (!p) return;
    ACC.estado(`${n}|${id}|${p.estado === e ? FLUJO[RANGO(p) - 1] : e}`);
  },
  repetir(x) { const [n, id] = x.split('|'), p = leer().mesas[n].pedidos.find(p => p.id === id); if (p) hablar(frase(n, minutos(p.hora), p.estado)); },
  anular(x) { const [n, id] = x.split('|'); if (seguro(id)) cambiar(d => { const p = d.mesas[n].pedidos.find(p => p.id === id); if (p) p.estado = 'anulado'; }, 'marcar', { p_id: id, p_estado: 'anulado' }); },
  cerrarmesa(x) { if (seguro('m' + x)) { ui.vista = null; const ids = leer().mesas[x].pedidos.map(p => p.id); cambiar(d => d.mesas[x] = { pedidos: [], llama: 0 }, 'liberar_mesa', { p_mesa: +x, p_ids: ids }); avisar('Mesa ' + x + ' libre'); } },
  tab(x) { ui.tab = x; ui.vista = null; ui.cat = null; ui.seguro = null; pintar(); scrollTo(0, 0); }, filtro(x) { ui.filtro = x; ui.vista = null; if (ui.tab !== 'lista') ui.tab = 'mapa'; pintar(); scrollTo(0, 0); },
  reiniciarmesas() { if (seguro('rm')) { cambiar(d => { d.mesas = mesasLibres(); d.prom = 0; }, 'liberar_mesa', {}); ui.tab = 'mapa'; pintar(); scrollTo(0, 0); avisar('Todas las mesas quedaron libres'); } },
  cargarejemplo() { if (seguro('re')) { leer(); const m = pedidosEjemplo(); cambiar(d => { d.mesas = m; }, 'cargar_ejemplo', { p_mesas: m }).then(() => { if (ui.voz) vigilar(true); }); if (ui.voz) vigilar(true); ui.tab = 'mapa'; pintar(); scrollTo(0, 0); avisar('Pedidos de ejemplo cargados'); } },
  reiniciarcarta() { if (seguro('rc')) { cambiarCarta(d => { d.carta = cartaInicial(); }); avisar('Carta original restaurada'); } },
  cat(x) { ui.cat = x || null; pintar(); scrollTo(0, 0); },
  luego() { ui.luego = true; pintar(); },
  async instalar() {
    if (!instalador) { ui.vista = 'instalar'; return pintarHoja(); }
    ui.vista = null; pintarHoja(); const i = instalador; i.prompt();
    if ((await i.userChoice).outcome === 'accepted') { instalador = null; recordarInstalada(); }
    pintar();
  },
  imprimir(x) { document.body.classList.toggle('una', !!x); $('.qrc.sola')?.classList.remove('sola'); if (x) $('#qr' + x).parentNode.classList.add('sola'); print(); },
  stock(x) { leer(); const hay = !PROD[x].hay; avisar(PROD[x].nombre + (hay ? ': hay' : ': agotado')); cambiarCarta(d => d.carta.forEach(c => c.productos.forEach(p => { if (p.id === x) p.hay = hay; }))); },
  nuevo(x) { ui.edit = { nombre: '', precio: '', desc: '', cat: x || leer().carta[0]?.id, ops: [] }; if (!ui.edit.cat) return avisar('Primero crea una categoría'); ui.vista = 'editar'; pintarHoja(); },
  edita(x) { leer(); ui.edit = structuredClone(PROD[x]); ui.seguro = null; ui.vista = 'editar'; pintarHoja(); },
  opstock(x) { tomar(); ui.edit.ops[x].hay = !ui.edit.ops[x].hay; pintarHoja(); },
  opquitar(x) { tomar(); ui.edit.ops.splice(x, 1); pintarHoja(); },
  opmas() { if (sumarOpcion()) { pintarHoja(); $('#e-o').focus(); } },
  borrar(x) { tomar(); if (seguro('b' + x)) { ui.vista = null; cambiarCarta(d => sacar(d, x)); avisar('Producto eliminado'); } },
  nuevacat() { ui.edit = { nombre: '', lugar: 'barra' }; ui.vista = 'categoria'; pintarHoja(); },
  editacat(x) { const c = leer().carta.find(c => c.id === x); ui.edit = { id: x, nombre: c.nombre, lugar: c.lugar }; ui.seguro = null; ui.vista = 'categoria'; pintarHoja(); },
  subir(x) { tomar(); cambiarCarta(d => { const i = d.carta.findIndex(c => c.id === x); if (i > 0) d.carta.splice(i - 1, 0, d.carta.splice(i, 1)[0]); }); avisar('Subió un lugar'); },
  borrarcat(x) { tomar(); if (seguro('k' + x)) { ui.vista = null; ui.cat = null; cambiarCarta(d => d.carta = d.carta.filter(c => c.id !== x)); avisar('Categoría eliminada'); } },
  quitarfoto() { tomar(); ui.edit.fotoNueva = ''; pintarHoja(); },
  cambiarclave() { ui.vista = 'clave'; pintarHoja(); },
  salir() { rpc(GARZON ? 'salir_garzon' : 'salir', { p_token: pase() }).catch(() => { }); cerrarSesion(); }
});
function mover(x, v) {
  const q = x.split('|')[0], L = structuredClone(leer().limites);
  L[q] = Math.min(60, Math.max(1, L[q] + v)); if (L.alto <= L.medio) q === 'alto' ? L.medio = Math.max(1, L.alto - 1) : L.alto = L.medio + 1; if (L.alto <= L.medio) L.alto = L.medio + 1;
  cambiar(d => { d.limites = L; }, 'guardar_limites', { p_medio: L.medio, p_alto: L.alto });
}
Object.assign(FORMAS, {
  async guardar(form) {
    if (hoja.querySelector('#e-o').value.trim() && !sumarOpcion()) return;
    tomar(); const f = ui.edit, v = parseInt(String(f.precio).replace(/\D/g, ''), 10);
    if (!f.nombre) { $('#e-n').focus(); return avisar('Falta el nombre'); }
    if (!(v > 0)) { $('#e-p').focus(); return avisar('Falta el precio'); }
    if (f.fotoNueva) {
      const b = form.querySelector('.btn:not([type])'), k = cid(); if (b) { b.disabled = true; b.textContent = 'Guardando la foto…'; }
      try { await insistir('guardar_foto', { p_id: k, p_datos: f.fotoNueva }); } catch (e) { hojaPrevia = ''; pintarHoja(); return avisar('No se guardó la foto. Revisa el internet y prueba de nuevo'); }
      guardarFotoLocal(k, f.fotoNueva); f.foto = k;
    } else if (f.fotoNueva === '') f.foto = '';
    if (ui.edit === f) ui.vista = null;
    const id = f.id || cid();
    cambiarCarta(d => {
      const viejo = f.id && sacar(d, f.id), c = d.carta.find(c => c.id === f.cat) || viejo?.c || d.carta[0];
      const p = { hay: true, pregunta: '', ...viejo?.p, id, nombre: f.nombre, precio: v, desc: f.desc, ops: f.ops };
      if (f.foto !== undefined) p.foto = f.foto;
      c.productos.splice(viejo && viejo.c === c ? viejo.i : c.productos.length, 0, p);
    });
    avisar('Guardado: ' + f.nombre);
  },
  guardarcat() {
    tomar(); const f = ui.edit; if (!f.nombre) { $('#k-n').focus(); return avisar('Falta el nombre'); }
    ui.vista = null; const id = f.id || (ui.cat = cid());
    cambiarCarta(d => { const c = d.carta.find(c => c.id === id); if (c) Object.assign(c, { nombre: f.nombre, lugar: f.lugar }); else d.carta.push({ id, nombre: f.nombre, lugar: f.lugar, productos: [] }); });
    avisar('Categoría guardada');
  },
  async entrar(form) {
    const b = form.querySelector('.btn'), i = form.elements.clave; if (!i.value) { i.focus(); return avisar('Escribe la contraseña'); }
    b.disabled = true;
    let r; try { r = await rpc('entrar', { p_clave: i.value, p_queda: form.elements.queda.checked }); } catch (e) { b.disabled = false; return avisar('No hay conexión. Revisa el internet y prueba de nuevo'); }
    b.disabled = false;
    if (!r.token) { i.select(); return avisar(r.error === 'espera' ? 'Demasiados intentos. Espera 10 minutos' : 'Esa contraseña no es'); }
    aviso.classList.remove('ver'); abrirSesion(r.token, form.elements.queda.checked); pintar(); scrollTo(0, 0); consultar();
  },
  async nuevaclave(form) {
    const e = form.elements, b = form.querySelector('.btn');
    if (e.nueva.value.length < 8) { e.nueva.focus(); return avisar('La nueva necesita 8 letras o números'); }
    if (e.nueva.value !== e.repite.value) { e.repite.focus(); return avisar('Las dos contraseñas nuevas no son iguales'); }
    b.disabled = true;
    let r; try { r = await rpc('cambiar_clave', { p_token: pase(), p_actual: e.actual.value, p_nueva: e.nueva.value }); } catch (x) { b.disabled = false; return avisar(x.message === 'sesion' ? 'La sesión terminó. Entra de nuevo' : 'No se guardó. Revisa el internet y prueba de nuevo'); }
    b.disabled = false;
    if (r.error) { e.actual.select(); return avisar(r.error === 'espera' ? 'Demasiados intentos. Espera 10 minutos' : 'La contraseña actual no es esa'); }
    ui.vista = null; pintarHoja(); avisar('Contraseña cambiada');
  }
});
document.addEventListener('change', async e => {
  if ('ver' in e.target.dataset) e.target.form.querySelectorAll('.campo').forEach(c => c.type = e.target.checked ? 'text' : 'password');
  if (e.target.id === 'e-f' && e.target.files[0]) {
    try { const f = await achicar(e.target.files[0]); tomar(); ui.edit.fotoNueva = f; pintarHoja(); } catch (x) { avisar('No pude abrir esa foto. Prueba con otra'); }
  }
});
setInterval(() => { if (document.hidden && !ui.voz) return; pintar(); if (ui.voz && dentro()) vigilar(); }, 1000);
setInterval(consultar, 1500);
pintar(); consultar();
