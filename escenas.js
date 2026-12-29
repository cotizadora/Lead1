'use strict';
/* Escenas de espera en la cuenta del cliente: la calavera del bar recibe, cocina, lleva y brinda.
   Son dibujos SVG movidos con CSS (estilo.css, "escenas"); la cabeza y el engranaje son los del emblema. */
const ESCENAS = (() => {
  const T = '#120e09';
  /* La mandíbula va aparte para que pueda reírse. */
  const cabeza = (x, y, w, risa = '') => { const h = w * 1320 / 820, c = h * 1030 / 1320; return `<g class="e-cab ${risa}"><ellipse cx="${x + w * .48}" cy="${y + h * .76}" rx="${w * .26}" ry="${h * .08}" fill="#090604"/><g class="e-man"><svg x="${x}" y="${y + c}" width="${w}" height="${h - c}" viewBox="0 1030 820 290"><image href="img/calavera.webp" width="820" height="1320"/></svg></g><svg x="${x}" y="${y}" width="${w}" height="${c + .6}" viewBox="0 0 820 1035"><image href="img/calavera.webp" width="820" height="1320"/></svg>`; };
  const brazo = (d, c) => `<path d="${d}" fill="none" stroke="${T}" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>`;
  const mano = (x, y, g = 0) => `<g transform="translate(${x} ${y}) rotate(${g})" fill="#e9d6a6" stroke="${T}" stroke-width="2.4" stroke-linejoin="round"><path d="M-10 5C-12-4-8-9-4-9L8-8C12-7 12 6 8 9L-5 10Z"/><path d="M-3-8V2M2-8V2M7-7V2" fill="none" stroke-width="1.8"/></g>`;
  const jarra = (x, y, k = 1, espejo = 1) => `<g transform="translate(${x} ${y}) scale(${k * espejo} ${k})"><path d="M20 10H34Q42 10 42 20V32Q42 42 34 42H20" fill="none" stroke="${T}" stroke-width="10"/><path d="M20 10H34Q42 10 42 20V32Q42 42 34 42H20" fill="none" stroke="#cfd6d2" stroke-width="5"/><path d="M-20 0H22L20 54H-18Z" fill="url(#e-cer)" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><path d="M-10 10V46M2 10V46M13 10V46" stroke="#fff3" stroke-width="4"/><path d="M-24 4C-28-8-16-14-10-10C-6-18 8-18 11-10C20-14 28-6 25 4C22 10 17 3 13 6C10 18 3 14 2 6C-4 3-8 10-12 8C-18 14-22 10-24 4Z" fill="#fff6e0" stroke="${T}" stroke-width="3" stroke-linejoin="round"/></g>`;
  const defs = `<defs><radialGradient id="e-luz" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#6a4a22"/><stop offset=".55" stop-color="#33261a"/><stop offset="1" stop-color="#15100b"/></radialGradient><linearGradient id="e-cer" x2="0" y2="1"><stop offset="0" stop-color="#f3bd45"/><stop offset="1" stop-color="#b86a12"/></linearGradient><linearGradient id="e-lat" x2="0" y2="1"><stop offset="0" stop-color="#e2b65a"/><stop offset=".45" stop-color="#8e6426"/><stop offset="1" stop-color="#4c3413"/></linearGradient><linearGradient id="e-ace"><stop offset="0" stop-color="#5d625f"/><stop offset=".35" stop-color="#eef2ee"/><stop offset=".6" stop-color="#98a09b"/><stop offset="1" stop-color="#474b48"/></linearGradient><linearGradient id="e-fue" x2="0" y2="1"><stop offset="0" stop-color="#d9241c"/><stop offset=".5" stop-color="#f08a1d"/><stop offset="1" stop-color="#ffe07a"/></linearGradient></defs>`;
  const remaches = Array.from({ length: 13 }, (_, i) => `<circle cx="${i * 30 + 1}" cy="193" r="3" fill="#f0cd7c" stroke="${T}" stroke-width="1.4"/>`).join('');
  const barra = `<g><rect x="-4" y="180" width="368" height="40" fill="url(#e-lat)" stroke="${T}" stroke-width="3"/><g class="e-rem">${remaches}</g></g>`;
  const rueda = `<g class="e-rue"><image href="img/engranaje.webp" x="85" y="-10" width="190" height="190"/></g>`;
  const chaleco = `<path d="M108 200C108 158 128 146 158 140H202C232 146 252 158 252 200Z" fill="#efe3c4" stroke="${T}" stroke-width="3"/><path d="M130 200C130 168 138 152 154 142L180 184L206 142C222 152 230 168 230 200Z" fill="#8f1511" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><path d="M180 146L163 137V157ZM180 146L197 137V157Z" fill="#1a130c" stroke="${T}" stroke-width="2" stroke-linejoin="round"/>`;
  const casaca = `<path d="M106 200C106 156 126 146 158 140H202C234 146 254 156 254 200Z" fill="#f5ead0" stroke="${T}" stroke-width="3"/><path d="M160 141L184 164L176 200M202 141L184 164" fill="none" stroke="${T}" stroke-width="2.5"/><g fill="#d9a441" stroke="${T}" stroke-width="1.4"><circle cx="164" cy="168" r="3.4"/><circle cx="198" cy="168" r="3.4"/></g><path d="M160 139Q180 156 201 139L198 150Q180 162 163 150Z" fill="#b71612" stroke="${T}" stroke-width="2.4" stroke-linejoin="round"/>`;
  const gorro = `<g class="e-gor"><path d="M150 52C130 48 130 20 153 20C158 2 200 2 206 20C230 20 230 48 209 52L207 66Q180 74 152 66Z" fill="#fbf3de" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><path d="M166 26Q163 38 167 50M181 22V50M196 26Q199 38 194 50" fill="none" stroke="#c9b68c" stroke-width="2.5" stroke-linecap="round"/><path d="M149 50Q180 60 210 50L209 68Q180 77 150 68Z" fill="#b71612" stroke="${T}" stroke-width="3" stroke-linejoin="round"/></g>`;
  const svg = (d, t) => `<svg viewBox="0 0 360 212" role="img" aria-label="${t}">${defs}<rect width="360" height="212" fill="url(#e-luz)"/>${d}</svg>`;

  const recibe = () => svg(`${rueda}${chaleco}${cabeza(138, 8, 84)}</g>${barra}
    <g class="e-com"><path d="M150 196L160 150H232L240 196Z" fill="#fff3d9" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><path d="M170 160H200M168 169H192M166 178H196" stroke="#8e7146" stroke-width="3" stroke-linecap="round"/><g class="e-mar"><circle cx="217" cy="176" r="13" fill="none" stroke="#b71612" stroke-width="3.5"/><path d="M210 176L215 182L225 170" fill="none" stroke="#b71612" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g></g>
    ${brazo('M124 168Q106 186 138 184', '#efe3c4')}${mano(146, 184, 90)}
    <g class="e-tim">${brazo('M240 166Q272 150 246 122', '#efe3c4')}<path d="M211 136H237V144H211Z" fill="#b71612" stroke="${T}" stroke-width="2.6"/><path d="M219 136C221 126 215 118 224 114C233 118 227 126 229 136Z" fill="url(#e-lat)" stroke="${T}" stroke-width="2.6"/>${mano(230, 120, 170)}</g>`, 'La calavera del bar timbra tu pedido');

  const comida = ['<path d="M-13-3L12-6L13 0L-12 4Z" fill="#f2bf45"/>', '<circle r="9" fill="#d5291f"/><path d="M-4-3L4 3M4-4L-3 4" stroke="#f7a08c" stroke-width="2.4"/>', '<rect x="-14" y="-5" width="28" height="10" rx="5" fill="#a63a1c"/>', '<path d="M-10 3C-9-9 9-10 10 2C6 7-5 8-10 3Z" fill="#6f9a35"/>'];
  const cocina = () => svg(`${rueda}${casaca}${cabeza(142, 24, 74)}${gorro}</g>${barra}
    ${brazo('M118 166Q92 186 126 190', '#f5ead0')}${mano(134, 190, 90)}
    <g transform="translate(296 180)"><path d="M-34 0H34L28 12H-28Z" fill="#241c14" stroke="${T}" stroke-width="3"/>${[-20, 0, 20].map((x, i) => `<g transform="translate(${x})"><path class="e-lla l${i}" d="M-11 0C-15-14-3-16-3-30C6-22 14-12 10 0Z" fill="url(#e-fue)"/></g>`).join('')}</g>
    ${comida.map((c, i) => `<g transform="translate(${276 + i * 14} 132)"><g class="e-vue v${i}" stroke="${T}" stroke-width="2.2" stroke-linejoin="round">${c}</g></g>`).join('')}
    <g class="e-sar">${brazo('M244 166Q262 172 252 148', '#f5ead0')}<path d="M246 139L262 140L262 146L246 146Z" fill="#241c14" stroke="${T}" stroke-width="3"/><path d="M256 130H338C336 154 326 158 316 158H280C268 158 258 152 256 130Z" fill="#39332c" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><path d="M262 135H331" stroke="#8a8073" stroke-width="3" stroke-linecap="round"/>${mano(250, 143, 90)}</g>`, 'La calavera chef cocina tu pedido');

  const coctel = () => svg(`${rueda}${chaleco}${cabeza(138, 8, 84)}</g>${barra}
    <g transform="translate(66 148)"><path d="M-24-20H24L4 8V30H16V36H-16V30H-4V8Z" fill="#dfe8e255" stroke="#e8efe9" stroke-width="3" stroke-linejoin="round"/><path d="M-17-13H17L2 6H-2Z" fill="#e4572e"/><circle cx="21" cy="-22" r="10" fill="#8fbf3f" stroke="${T}" stroke-width="2.4"/><path d="M21-31V-13M12-22H30" stroke="#e4f0b8" stroke-width="2"/></g>
    <g class="e-agi">${brazo('M236 168Q286 176 282 128', '#efe3c4')}<g transform="translate(284 92) rotate(18)"><path d="M-15-14H15L20 40H-20Z" fill="url(#e-ace)" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><path d="M-15-14L-9-32H9L15-14Z" fill="url(#e-ace)" stroke="${T}" stroke-width="3" stroke-linejoin="round"/><rect x="-8" y="-44" width="16" height="12" rx="3" fill="url(#e-lat)" stroke="${T}" stroke-width="3"/></g>${mano(276, 118, 200)}</g>
    <g class="e-gol" stroke="#f7d69c" stroke-width="4" stroke-linecap="round"><path d="M318 62L330 52M326 86H341M318 110L330 119"/></g>`, 'La calavera del bar agita tus tragos');

  const botella = (x, c, h) => `<path d="M${x - 9} 92V${92 - h}Q${x - 9} ${84 - h} ${x - 4} ${80 - h}V${66 - h}H${x + 4}V${80 - h}Q${x + 9} ${84 - h} ${x + 9} ${92 - h}V92Z" fill="${c}" stroke="${T}" stroke-width="2.4"/><rect x="${x - 9}" y="${74 - h / 3}" width="18" height="12" fill="#f7d69c" stroke="${T}" stroke-width="1.6"/>`;
  const estante = [0, 180, 360].map(o => `<g transform="translate(${o})">${botella(18, '#4d6b2d', 32)}${botella(46, '#8c3a16', 24)}${botella(72, '#c98a25', 36)}${botella(104, '#5b1a14', 28)}${botella(132, '#3d5a5a', 34)}${botella(160, '#a5651b', 22)}</g>`).join('') + `<rect x="0" y="92" width="545" height="9" fill="url(#e-lat)" stroke="${T}" stroke-width="2.4"/>`;
  const lleva = () => svg(`<g class="e-est" opacity=".75">${estante}</g>
    <g class="e-tro">${brazo('M128 168Q92 176 106 196', '#efe3c4')}${chaleco}${cabeza(138, 8, 84)}</g></g>
    <g class="e-ban">${brazo('M236 166Q292 168 288 122', '#efe3c4')}${mano(288, 110, 180)}<path d="M226 94H350L340 104H236Z" fill="url(#e-ace)" stroke="${T}" stroke-width="3" stroke-linejoin="round"/>${jarra(254, 53, .74)}<g transform="translate(314 93)" stroke="${T}" stroke-width="2.6" stroke-linejoin="round"><path d="M-22-14C-22-36 22-36 22-14Z" fill="#c9822e"/><path d="M-25-14Q-18-6-12-13T0-13T12-13T25-14V-9H-25Z" fill="#7fa53a"/><rect x="-23" y="-10" width="46" height="7" rx="3" fill="#6b2f16"/><path d="M-22-3H22V-1Q22 1 18 1H-18Q-22 1-22-1Z" fill="#c9822e"/></g></g>
    <g class="e-cor">${barra}</g><g class="e-vie" stroke="#f7d69c" stroke-width="4" stroke-linecap="round"><path d="M14 122H70M30 142H92M8 162H54"/></g>`, 'La calavera del bar va llegando con tu pedido');

  const salud = () => svg(`${rueda}${chaleco}${cabeza(138, 4, 84, 'rie')}</g>${barra}
    <g class="e-chi">${brazo('M118 176Q70 188 84 162', '#efe3c4')}${jarra(110, 122, 1, -1)}${mano(80, 150, 90)}</g><g class="e-chd">${brazo('M242 176Q290 188 276 162', '#efe3c4')}${jarra(250, 122, 1)}${mano(280, 150, 270)}</g>`, 'La calavera del bar brinda contigo');

  const COLORES = ['#b71612', '#d9a441', '#fbe6bd', '#e4572e', '#8fbf3f'];
  /* Papel picado y uñetas de guitarra. Las posiciones son fijas para que la pantalla no se redibuje sola. */
  const confeti = Array.from({ length: 30 }, (_, i) => `<i style="--x:${Math.round(i * 61.8) % 100}%;--l:${((i * 29) % 90) - 45}px;--s:${120 + (i * 37) % 110}px;--g:${(i * 83) % 720 - 360}deg;--d:${(i % 6) * 70}ms;--c:${COLORES[i % 5]}" class="${i % 3 ? '' : 'una'}"></i>`).join('');
  return { nuevo: () => [recibe(), '¡Pedido recibido!', 'Ya está en buenas manos. Relájate y disfruta.'],
    preparando: chef => chef ? [cocina(), 'Estamos cocinando tu pedido', 'El chef ya está en la sartén.'] : [coctel(), 'Estamos preparando tus tragos', 'Bien agitados, como corresponde.'],
    lista: () => [lleva(), '¡Ya va llegando!', 'Haz espacio en la mesa.'],
    entregado: () => [salud(), '¡Salud!', 'Que lo disfruten.'], confeti };
})();
/* El pedido más cercano a llegar manda la escena. Si ya llegó todo, se brinda. */
function vEscena(ped) {
  if (!ped.length) return '';
  const orden = Object.keys(PASOS), va = p => orden.indexOf(paraCliente(p.estado)), faltan = ped.filter(p => p.estado !== 'entregado');
  const p = (faltan.length ? faltan : ped).reduce((a, b) => va(b) > va(a) ? b : a), e = paraCliente(p.estado);
  const [dibujo, titulo, texto] = ESCENAS[e](p.items.some(i => i.lugar === 'cocina'));
  return `<section class="escena ${e}"><div class="cuadro">${dibujo}<div class="confeti" aria-hidden="true">${ESCENAS.confeti}</div></div><div role="status"><h3>${titulo}</h3><p>${faltan.length > 1 ? `Tu pedido de las ${reloj(p.hora)}. ` : ''}${texto}</p></div></section>`;
}
