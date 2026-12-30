// Icônes, avatars et illustrations générées pour les jeux sans jaquette.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const hacher = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const trait = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONES = {
  web: trait('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>'),
  biblio: trait('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  plus: trait('<path d="M12 5v14M5 12h14"/>'),
  cherche: trait('<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>'),
  reglages: trait('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>'),
  retour: trait('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  recharger: trait('<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5"/>'),
  maison: trait('<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>'),
  points: trait('<path stroke-width="3.5" d="M5 12h.01M12 12h.01M19 12h.01"/>'),
  jouer: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
  jeux: trait('<rect x="3" y="7" width="13" height="13" rx="2.5"/><path d="M8 4h10a3 3 0 0 1 3 3v9"/>'),
  photo: trait('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  son: trait('<path d="M4 9.5v5h4l5 4v-13l-5 4zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>'),
  marche: trait('<path d="M12 3v9M6.5 6.5a8 8 0 1 0 11 0"/>'),
  personne: trait('<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>'),
  ecran: trait('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8"/>'),
  manette: trait('<path d="M7 7h10c3 0 4 4 4.500 8 .3 3-2.500 3.500-4 1.500L16 15H8l-1.500 1.500c-1.500 2-4.300 1.500-4-1.500C3 11 4 7 7 7zM8 9.500v3M6.500 11h3M15.500 11h.01"/>'),
  puce: trait('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 2v4M14 2v4M10 18v4M14 18v4M2 10h4M2 14h4M18 10h4M18 14h4"/>'),
  maj: trait('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  dossier: trait('<path d="M3 6h6l2 3h10v10H3z"/>'),
  bluetooth: trait('<path d="m7 7 10 10-5 4V3l5 4L7 17"/>'),
  moins: trait('<path d="M5 12h14"/>'),
  crayon: trait('<path d="m4 20 1-4L16 5l3 3L8 19zM14 7l3 3"/>'),
  horloge: trait('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>'),
  corbeille: trait('<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>'),
  lumiere: trait('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>'),
  info: trait('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.500v.01"/>'),
  alerte: trait('<path d="M12 4 2.500 20h19zM12 10v4.500M12 17.300v.01"/>'),
  fermer: trait('<path d="m6 6 12 12M18 6 6 18"/>'),
};

const coupe = (c1, c2) => `<svg viewBox="0 0 60 64" aria-hidden="true"><path fill="none" stroke="${c2}" stroke-width="5" d="M15 12H6c0 13 5 18 13 19M45 12h9c0 13-5 18-13 19"/><path fill="${c1}" d="M13 5h34v14c0 13-7 21-17 21S13 32 13 19z"/><path fill="${c2}" d="M30 5h17v14c0 13-7 21-17 21z" opacity=".55"/><path fill="${c2}" d="M26 40h8v10h-8zM18 50h24v7H18z"/></svg>`;
const COUPES = { platine: coupe('#dfeaf6', '#8fb0d6'), or: coupe('#ffd968', '#c58a1c'), argent: coupe('#e3e6ec', '#9299a8'), bronze: coupe('#eda383', '#a8532f') };

const TEINTES = [8, 38, 150, 188, 214, 262, 322, 350];
const portrait = p => p?.photo ? `<span class="avatar"><img src="${esc(p.photo)}" alt=""></span>` : avatar(p?.avatar ?? 4, p?.teinte);
function avatar(n, teinte) {
  const t = teinte ?? TEINTES[n % 8];
  const f = [
    '<path d="M50 20 80 74H20z"/>', '<circle cx="50" cy="50" r="25"/>', '<rect x="26" y="26" width="48" height="48" rx="9"/>', '<path d="M50 16l9 24 25 1-20 16 7 25-21-14-21 14 7-25-20-16 25-1z"/>',
    '<path d="M50 80C10 52 28 22 50 38c22-16 40 14 0 42z"/>', '<path d="M40 20h20v20h20v20H60v20H40V60H20V40h20z"/>', '<path d="M62 18a34 34 0 1 0 20 44A28 28 0 0 1 62 18z"/>', '<path d="M56 14 26 56h20l-4 30 32-44H53z"/>',
    '<path d="M52 12c4 18 23 25 23 47a25 25 0 0 1-50 0c0-13 9-19 12-30 4 5 6 9 7 15 7-9 9-20 8-32z"/>', '<path d="M18 74V34l17 15 15-27 15 27 17-15v40z"/>', '<path d="M50 14c17 22 25 33 25 46a25 25 0 0 1-50 0c0-13 8-24 25-46z"/>', '<path d="M50 14 80 50 50 86 20 50z"/>',
    '<path fill-rule="evenodd" d="M50 20a30 30 0 1 0 0 60 30 30 0 0 0 0-60zm0 17a13 13 0 1 1 0 26 13 13 0 0 1 0-26z"/>', '<path d="m33 20 17 17 17-17 13 13-17 17 17 17-13 13-17-17-17 17-13-13 17-17-17-17z"/>', '<path d="M50 16 80 33v34L50 84 20 67V33z"/>', '<path fill-rule="evenodd" d="M25 82V45a25 25 0 0 1 50 0v37l-8-8-8.500 8-8.500-8-8.500 8-8.500-8zM41 41a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm18 0a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/>',
  ][n % 16];
  return `<span class="avatar"><svg viewBox="0 0 100 100"><path fill="hsl(${t} 62% 42%)" d="M0 0h100v100H0z"/><g fill="hsl(${t} 90% 92%)">${f}</g></svg></span>`;
}

// Un paysage par jeu : cinq scènes, couleurs tirées de la console et du titre.
function paysage(jeu, teinte, large) {
  const h = hacher(jeu.titre + jeu.systeme), t = teinte + (h % 36) - 18, t2 = t + 32;
  const W = large ? 1600 : 400, H = large ? 900 : 400, u = H / 400, cx = W * (large ? .7 : .5);
  const c = (l, s = 48, x = t) => `hsl(${x} ${s}% ${l}%)`;
  const alea = i => ((Math.imul(h ^ (i * 2654435761), 1597334677) >>> 0) % 1000) / 1000;
  const id = `g${h.toString(36)}${large ? 'l' : 'p'}`;
  const crete = (y, amp, g, n) => { let d = `M0 ${H}V${y}`; for (let i = 0; i <= n; i++) { const x = (i / n) * W, px = ((i - .5) / n) * W; d += i ? `Q${px} ${y - amp * alea(g + i)} ${x} ${y - amp * .45 * alea(g + i + 50)}` : ''; } return `${d}V${H}z`; };
  const n = large ? 7 : 3;
  const ciel = `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${c(20)}"/><stop offset="1" stop-color="${c(62, 62, t2)}"/></linearGradient></defs><path fill="url(#${id})" d="M0 0h${W}v${H}H0z"/>`;
  const etoiles = Array.from({ length: large ? 60 : 16 }, (_, i) => `<circle cx="${alea(i) * W}" cy="${alea(i + 99) * H * .5}" r="${(1 + alea(i + 7) * 1.6) * u}" fill="#fff" opacity="${.35 + alea(i + 3) * .5}"/>`).join('');
  const astre = (y, r) => `<circle cx="${cx}" cy="${y * u}" r="${r * u}" fill="${c(86, 85, t2)}"/>`;
  const monts = crete(H * .72, 190 * u, 1, n).replace(/^/, `<path fill="${c(40, 44, t2)}" d="`) + '"/>' + `<path fill="${c(27)}" d="${crete(H * .84, 120 * u, 20, n)}"/><path fill="${c(14)}" d="${crete(H * .95, 70 * u, 40, n)}"/>`;
  const ville = [[.5, c(38, 42, t2), 60], [.62, c(24), 90], [.8, c(12), 130]].map(([y, f, w], k) => {
    let r = '';
    for (let x = 0, i = 0; x < W; i++) { const l = w * u * (.6 + alea(i + k * 70)), top = H * y - alea(i + k * 70 + 9) * 110 * u; r += `<path fill="${f}" d="M${x} ${H}V${top}h${l + 1}V${H}z"/>`; if (k === 1) for (let q = 0; q < 5; q++) if (alea(i * 9 + q) > .45) r += `<path fill="${c(82, 90, t2)}" d="M${x + l * .3} ${top + (16 + q * 22) * u}h${l * .16}v${8 * u}h${-l * .16}z"/>`; x += l; }
    return r;
  }).join('');
  const mer = `<path fill="${c(34, 55)}" d="M0 ${H * .62}h${W}V${H}H0z"/>` + Array.from({ length: 7 }, (_, i) => `<path fill="${c(84, 85, t2)}" opacity="${.75 - i * .08}" d="M${cx - (74 - i * 8) * u * (.6 + alea(i))} ${H * .645 + i * 19 * u}h${(148 - i * 14) * u}v${5 * u}h${-(140 - i * 14) * u}z"/>`).join('')
    + `<path fill="${c(12)}" d="M${cx - 150 * u} ${H * .62 + 14 * u}c${30 * u} ${-44 * u} ${70 * u} ${-40 * u} ${96 * u} 0zM${cx - 112 * u} ${H * .57}l${5 * u} ${-104 * u}h${18 * u}l${5 * u} ${104 * u}z"/><path fill="${c(90, 90, t2)}" d="M${cx - 107 * u} ${H * .57 - 118 * u}h${18 * u}v${14 * u}h${-18 * u}z"/>`;
  const planete = `<circle cx="${cx}" cy="${H * .56}" r="${120 * u}" fill="${c(56, 60, t2)}"/><path fill="${c(30, 52)}" d="M${cx + 40 * u} ${H * .56 - 113 * u}a${120 * u} ${120 * u} 0 1 1 ${-140 * u} ${184 * u}a${132 * u} ${132 * u} 0 0 0 ${140 * u} ${-184 * u}z"/><g transform="translate(${cx} ${H * .56}) rotate(-18)"><path fill="none" stroke="${c(88, 70, t2)}" stroke-width="${11 * u}" d="M${-116 * u} ${-14 * u}C${-260 * u} ${34 * u} ${-120 * u} ${64 * u} 0 ${60 * u}S${260 * u} ${34 * u} ${116 * u} ${-14 * u}"/></g>`;
  const circuit = `<path fill="${c(24)}" d="M0 ${H * .56}h${W}V${H}H0z"/><path fill="${c(13)}" d="M${cx - 12 * u} ${H * .56}h${24 * u}L${cx + 270 * u} ${H}H${cx - 270 * u}z"/>` + [0, 1, 2, 3].map(i => { const a = H * (.58 + i * i * .035 + i * .03), b = a + (8 + i * 11) * u, w = (2 + i * 4) * u; return `<path fill="${c(92, 90, t2)}" d="M${cx - w} ${a}h${2 * w}L${cx + w * 1.4} ${b}h${-2.8 * w}z"/>`; }).join('');
  const scene = [astre(150, 58) + monts, etoiles + astre(110, 40) + ville, astre(190, 74) + mer, etoiles + planete, astre(224, 92) + circuit][(h >>> 9) % 5];
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ciel}${scene}${large ? '' : etiquette(jeu.titre)}</svg>`;
}
function etiquette(titre) {
  const lignes = [''];
  for (const m of titre.split(' ')) { const l = lignes.at(-1); if (l && (l + m).length > 12) lignes.push(m); else lignes[lignes.length - 1] = (l + ' ' + m).trim(); }
  const v = lignes.slice(0, 4), t = Math.min(58, 560 / Math.max(...v.map(l => l.length)));
  return `<g font-family="Archivo,sans-serif" font-weight="800" font-size="${t}" fill="#fff" stroke="#0b0f1a" stroke-opacity=".55" stroke-width="7" paint-order="stroke" stroke-linejoin="round">${v.map((l, i) => `<text x="30" y="${372 - (v.length - 1 - i) * t * 1.02}">${esc(l)}</text>`).join('')}</g>`;
}
