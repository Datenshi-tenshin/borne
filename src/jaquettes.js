// Jaquettes des jeux, cherchées dans la collection libre « libretro-thumbnails » sur GitHub.
// Seuls la console et le nom de l'image trouvée sont demandés au site : la comparaison des titres se fait ici.
const fs = require('node:fs');
const path = require('node:path');
const { titre } = require('./bibliotheque');

const DEPOTS = {
  ps1: 'Sony_-_PlayStation', ps2: 'Sony_-_PlayStation_2', ps3: 'Sony_-_PlayStation_3', psp: 'Sony_-_PlayStation_Portable', psvita: 'Sony_-_PlayStation_Vita',
  nes: 'Nintendo_-_Nintendo_Entertainment_System', snes: 'Nintendo_-_Super_Nintendo_Entertainment_System', n64: 'Nintendo_-_Nintendo_64',
  gc: 'Nintendo_-_GameCube', wii: 'Nintendo_-_Wii', wiiu: 'Nintendo_-_Wii_U', gb: 'Nintendo_-_Game_Boy', gbc: 'Nintendo_-_Game_Boy_Color',
  gba: 'Nintendo_-_Game_Boy_Advance', nds: 'Nintendo_-_Nintendo_DS', '3ds': 'Nintendo_-_Nintendo_3DS', mastersystem: 'Sega_-_Master_System_-_Mark_III',
  megadrive: 'Sega_-_Mega_Drive_-_Genesis', saturn: 'Sega_-_Saturn', dreamcast: 'Sega_-_Dreamcast', xbox: 'Microsoft_-_Xbox', xbox360: 'Microsoft_-_Xbox_360',
};
const JOUR = 864e5, ROMAINS = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', xi: '11', xii: '12', xiii: '13' };

const mots = t => titre(t).replace(/\bGTA\b/g, 'Grand Theft Auto').replace(/ \(disque \d+\)$/, '').normalize('NFD').replace(/\p{M}|['’]/gu, '').toLowerCase()
  .split(/[^\p{L}\p{N}]+/u).filter(m => m && m !== 'the' && m !== 'and').map(m => ROMAINS[m] || m);
const nombres = l => l.filter(m => /\d/.test(m)).sort().join();

function region(nom) {
  if (/\((?:[^)]*, ?)?(?:demo|beta|proto|sample|kiosk|pirate|hack)/i.test(nom)) return -10;
  return [/\([^)]*France/, /\([^)]*Europe/, /\(World/, /\([^)]*USA/].reduce((s, r, i) => s || (r.test(nom) ? 4 - i : 0), 0);
}

// Renvoie le nom de l'image la plus proche, ou null plutôt qu'une image d'un autre jeu.
function choisir(images, titres) {
  let mieux = null, note = 0;
  const cherches = titres.filter(Boolean).map(mots).filter(l => l.length);
  for (const image of images) {
    const la = mots(image.replace(/\.png$/i, ''));
    for (const l of cherches) {
      if (nombres(l) !== nombres(la)) continue;
      const communs = l.filter(m => la.includes(m)).length;
      const ressemblance = l.join('') === la.join('') ? 2 : 2 * communs / (l.length + la.length);
      if (ressemblance < .8) continue;
      const n = ressemblance * 100 + region(image);
      if (n > note) { note = n; mieux = image; }
    }
  }
  return mieux;
}

async function lireJson(fetch, url) {
  const r = await fetch(url, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`GitHub a répondu ${r.status}`);
  return r.json();
}
async function liste(systeme, cache, fetch, genre) {
  const f = path.join(cache, `${genre === 'Named_Boxarts' ? 'jaquettes' : genre}-${systeme}.json`);
  let ancien;
  try { ancien = JSON.parse(fs.readFileSync(f, 'utf8')); if (Date.now() - ancien.date < 30 * JOUR) return ancien.images; } catch { /* pas encore en cache */ }
  try {
    const base = `https://api.github.com/repos/libretro-thumbnails/${DEPOTS[systeme]}/git/trees/`;
    const dossier = (await lireJson(fetch, `${base}master`)).tree.find(e => e.path === genre);
    if (!dossier) return [];
    const images = (await lireJson(fetch, base + dossier.sha)).tree.map(e => e.path).filter(n => /\.png$/i.test(n));
    fs.writeFileSync(f, JSON.stringify({ date: Date.now(), images }));
    return images;
  } catch (e) { if (ancien) return ancien.images; throw e; }
}

// Image d'un jeu : { octets }, ou null si la collection n'en a pas. Une panne de réseau lève une erreur.
async function chercher(jeu, cache, fetch, genre = 'Named_Boxarts') {
  if (!DEPOTS[jeu.systeme]) return null;
  const images = await liste(jeu.systeme, cache, fetch, genre);
  let nom = choisir(images, titres(jeu));
  for (let essai = 0; nom && essai < 3; essai++) {
    const r = await fetch(`https://raw.githubusercontent.com/libretro-thumbnails/${DEPOTS[jeu.systeme]}/master/${genre}/${encodeURIComponent(nom)}`, { signal: AbortSignal.timeout(30000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GitHub a répondu ${r.status}`);
    const octets = Buffer.from(await r.arrayBuffer());
    if (octets.readUInt32BE(0) === 0x89504e47) return { octets };
    // Certaines entrées ne contiennent que le nom d'une autre image.
    nom = octets.length < 400 ? path.posix.basename(octets.toString('utf8').trim()) : null;
    if (!images.includes(nom)) return null;
  }
  return null;
}
const titres = jeu => [path.basename(jeu.id).replace(/\.[a-z0-9]{2,4}$/i, ''), jeu.titreEn, jeu.titre];

// Grande illustration du même jeu dans la boutique Steam, quand il y est vendu. Seul le titre du jeu est envoyé.
async function illustration(jeu, fetch) {
  const nom = titre(jeu.titreEn || jeu.titre);
  const r = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(nom)}&l=english&cc=US`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  const trouves = (await r.json()).items || [], choisi = choisir(trouves.map(x => x.name), titres(jeu)), id = trouves.find(x => x.name === choisi)?.id;
  if (!Number.isInteger(id)) return null;
  const i = await fetch(`https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_hero.jpg`, { signal: AbortSignal.timeout(30000) });
  if (!i.ok) return null;
  const octets = Buffer.from(await i.arrayBuffer());
  return octets.readUInt16BE(0) === 0xffd8 ? { octets, ext: 'jpg', grande: true } : null;
}
// Fond d'un jeu : grande illustration, sinon écran-titre, image du jeu ou jaquette. Une source en panne n'empêche pas les autres.
async function fond(jeu, cache, fetch) {
  let panne = null;
  for (const essai of [() => illustration(jeu, fetch), ...['Named_Titles', 'Named_Snaps', 'Named_Boxarts'].map(g => () => chercher(jeu, cache, fetch, g))]) {
    try { const r = await essai(); if (r) return { ext: 'png', ...r }; } catch (e) { panne = e; }
  }
  if (panne) throw panne;
  return null;
}
module.exports = { fond, chercher, choisir, DEPOTS };
