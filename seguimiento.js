'use strict';
/* Línea de tiempo del pedido, fija abajo. Avanza sola con la etapa que marca el local, y lo que viene en camino se dibuja sobre ella.
   Vive fuera de #app para que el avance se vea y la animación no parta de nuevo cada vez que cambia la carta. */
const TRAMOS = { nuevo: 'Recibido', preparando: 'Preparando', lista: 'En camino', entregado: 'Entregado' };
const DIBUJO = (() => {
  const T = '#120e09', b = `stroke="${T}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
  const defs = '<defs><linearGradient id="d-cer" x2="0" y2="1"><stop offset="0" stop-color="#f3bd45"/><stop offset="1" stop-color="#b86a12"/></linearGradient><linearGradient id="d-ace"><stop offset="0" stop-color="#6b716d"/><stop offset=".35" stop-color="#f1f5f1"/><stop offset=".6" stop-color="#a3aba6"/><stop offset="1" stop-color="#535855"/></linearGradient><linearGradient id="d-fue" x2="0" y2="1"><stop offset="0" stop-color="#d9241c"/><stop offset=".5" stop-color="#f08a1d"/><stop offset="1" stop-color="#ffe07a"/></linearGradient><linearGradient id="d-lat" x2="0" y2="1"><stop offset="0" stop-color="#f0cd7c"/><stop offset="1" stop-color="#8e6426"/></linearGradient></defs>';
  const jarra = (x, y, k, l = 1) => `<g transform="translate(${x} ${y}) scale(${k * l} ${k})"><path d="M20 10H34Q42 10 42 20V32Q42 42 34 42H20" fill="none" stroke="${T}" stroke-width="11"/><path d="M20 10H34Q42 10 42 20V32Q42 42 34 42H20" fill="none" stroke="#cfd6d2" stroke-width="5"/><path d="M-20 0H22L20 54H-18Z" fill="url(#d-cer)" stroke="${T}" stroke-width="4" stroke-linejoin="round"/><path d="M-9 12V46M3 12V46M13 12V46" stroke="#fff4" stroke-width="4"/><path d="M-24 4C-28-8-16-14-10-10C-6-18 8-18 11-10C20-14 28-6 25 4C22 10 17 3 13 6C10 18 3 14 2 6C-4 3-8 10-12 8C-18 14-22 10-24 4Z" fill="#fff6e0" stroke="${T}" stroke-width="4" stroke-linejoin="round"/></g>`;
  const svg = d => `<svg viewBox="0 0 110 74" aria-hidden="true">${defs}${d}</svg>`;
  const comida = ['<path d="M-9-3L8-5L9 0L-8 3Z" fill="#f2bf45"/>', '<circle r="6" fill="#d5291f"/>', '<rect x="-10" y="-4" width="20" height="8" rx="4" fill="#a63a1c"/>'];
  return {
    comanda: svg(`<g class="d-sube"><path d="M33 4L39 8L45 4L51 8L57 4L63 8L69 4L75 8V70H33Z" fill="#fff3d9" ${b}/><path d="M41 20H61M41 29H67M41 38H57" stroke="#8e7146" stroke-width="3.4" stroke-linecap="round"/></g><g class="d-timbre"><circle cx="70" cy="52" r="15" fill="#b71612" ${b}/><path class="d-visto" d="M62 52L68 58L78 46" fill="none" stroke="#fff3d9" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></g>`),
    sarten: svg(`${[36, 52, 68].map((x, i) => `<g transform="translate(${x} 73)"><path class="d-llama l${i}" d="M-9 0C-12-10-3-12-3-21C5-15 11-9 8 0Z" fill="url(#d-fue)"/></g>`).join('')}${comida.map((c, i) => `<g transform="translate(${40 + i * 12} 41)"><g class="d-vuela v${i}" ${b}>${c}</g></g>`).join('')}<g class="d-saltea"><path d="M76 45L104 38" stroke="${T}" stroke-width="10" stroke-linecap="round"/><path d="M78 44.500L103 38.500" stroke="#8a4a22" stroke-width="5" stroke-linecap="round"/><path d="M23 40H81C80 55 72 58 65 58H39C31 58 24 55 23 40Z" fill="#4b443b" ${b}/><path d="M29 45H75" stroke="#a09686" stroke-width="2.6" stroke-linecap="round"/></g>`),
    coctelera: svg(`<g class="d-brillo" stroke="#f7d69c" stroke-width="3.4" stroke-linecap="round"><path d="M22 20L13 14M18 36H7M88 20L97 14M92 36H103"/></g><g class="d-agita"><path d="M39 28H71L76 70H34Z" fill="url(#d-ace)" ${b}/><path d="M39 28L45 13H65L71 28Z" fill="url(#d-ace)" ${b}/><rect x="47" y="3" width="16" height="11" rx="3" fill="url(#d-lat)" ${b}/><path d="M37 46H73" stroke="#b71612" stroke-width="6"/></g>`),
    bandeja: svg(`<g class="d-viento" stroke="#f7d69c" stroke-width="3.4" stroke-linecap="round"><path d="M2 26H16M0 42H12M4 58H18"/></g><g class="d-lleva"><path d="M20 60H106L98 69H28Z" fill="url(#d-ace)" ${b}/>${jarra(43, 18, .76)}<g transform="translate(84 59.500) scale(.86)" ${b}><path d="M-20-15C-20-35 20-35 20-15Z" fill="#c9822e"/><path d="M-23-15Q-17-7-11-14T0-14T11-14T23-15V-9H-23Z" fill="#7fa53a"/><rect x="-21" y="-10" width="42" height="7" rx="3" fill="#7a3518"/><path d="M-20-3H20V0H-20Z" fill="#c9822e"/></g></g>`),
    salud: svg(`<g class="d-izq">${jarra(40, 27, .74, -1)}</g><g class="d-der">${jarra(70, 27, .74)}</g>`)
  };
})();
const PICADO = Array.from({ length: 34 }, (_, i) => `<i style="--x:${Math.round(i * 61.8) % 100}%;--l:${((i * 29) % 90) - 45}px;--s:${110 + (i * 37) % 170}px;--g:${(i * 83) % 720 - 360}deg;--d:${(i % 6) * 70}ms;--c:${['#b71612', '#d9a441', '#fbe6bd', '#e4572e', '#8fbf3f'][i % 5]}" class="${i % 3 ? '' : 'una'}"></i>`).join('');

/* Manda el pedido más cercano a llegar. Diez minutos después de entregado todo, la línea se guarda. */
function aSeguir(ped) {
  const orden = Object.keys(TRAMOS), va = p => orden.indexOf(paraCliente(p.estado)), faltan = ped.filter(p => p.estado !== 'entregado');
  const l = faltan.length ? faltan : ped.filter(p => ahora() - p.fin < 10 * MIN); if (!l.length) return null;
  const p = l.reduce((a, b) => va(b) > va(a) ? b : a), e = paraCliente(p.estado), cocina = p.items.some(i => i.lugar === 'cocina');
  const [dibujo, titulo] = { nuevo: ['comanda', '¡Pedido recibido!'], preparando: cocina ? ['sarten', 'Cocinando tu pedido'] : ['coctelera', 'Preparando tus tragos'], lista: ['bandeja', '¡Tu pedido va llegando!'], entregado: ['salud', '¡Salud! Que lo disfruten'] }[e];
  return { p, e, paso: orden.indexOf(e), dibujo, titulo, varios: faltan.length > 1 };
}
const linea = document.createElement('section');
linea.id = 'linea'; linea.hidden = true; linea.setAttribute('aria-label', 'Avance de tu pedido');
linea.innerHTML = `<button class="ltit" data-a="pedidos"><span><b role="status"></b><small></small></span><i>Ver mi cuenta</i></button><div class="via"><div class="carril"><i class="lleno"></i><i class="sigue"></i><i class="est"></i><i class="est"></i><i class="est"></i><i class="est"></i><div class="movil"></div></div></div><ol>${Object.values(TRAMOS).map(t => `<li>${t}</li>`).join('')}</ol><div class="confeti" aria-hidden="true"></div>`;
let lineaPrevia = '';
function pintarLinea() {
  const n = mesaActual(), s = n ? aSeguir(vivos(leer().mesas[n])) : null, enCuenta = ui.vista === 'pedidos' && hoja.open, sitio = enCuenta ? hoja : document.body;
  linea.hidden = !s;
  if (linea.parentNode !== sitio) sitio.append(linea);
  const carro = enCuenta ? null : app.querySelector('.carro');
  linea.style.bottom = (carro ? carro.offsetHeight : 0) + 'px'; linea.classList.toggle('sobre', !!carro);
  if (!s) { lineaPrevia = ''; return app.style.removeProperty('--pie'); }
  linea.querySelector('small').textContent = (s.varios ? `Pedido de las ${reloj(s.p.hora)}, ` : 'Pediste ') + (s.e === 'entregado' ? `a las ${reloj(s.p.hora)}` : `hace ${minutos(s.p.hora)} min`);
  const clave = s.p.id + s.e;
  if (clave !== lineaPrevia) {
    const nueva = !lineaPrevia.startsWith(s.p.id); lineaPrevia = clave;
    if (nueva) linea.classList.add('quieta');
    linea.dataset.e = s.e; linea.style.setProperty('--v', s.paso / 3);
    linea.querySelector('.ltit b').textContent = s.titulo; linea.querySelector('.movil').innerHTML = DIBUJO[s.dibujo];
    linea.querySelectorAll('.est').forEach((x, i) => x.classList.toggle('ok', i <= s.paso));
    linea.querySelectorAll('li').forEach((x, i) => { x.classList.toggle('ok', i <= s.paso); if (i === s.paso) x.setAttribute('aria-current', 'step'); else x.removeAttribute('aria-current'); });
    linea.querySelector('.confeti').innerHTML = PICADO;
    if (nueva) { linea.offsetWidth; linea.classList.remove('quieta'); }
  }
  if (!enCuenta) app.style.setProperty('--pie', linea.offsetHeight + (carro ? carro.offsetHeight : 0) + 24 + 'px');
}
alPintar = pintarLinea;
hoja.addEventListener('close', pintarLinea);
