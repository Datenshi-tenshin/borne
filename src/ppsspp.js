// PPSSPP : où il range ses fichiers, et réglages d'image d'un jeu posés le temps d'une partie.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const lire = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
// installed.txt, à côté du programme, annonce des données dans Documents, ou dans le dossier qu'il nomme.
function dossier(exe, documents) {
  if (process.platform === 'darwin') return path.join(os.homedir(), '.config', 'ppsspp');
  const ici = path.dirname(exe), ailleurs = lire(path.join(ici, 'installed.txt'));
  return ailleurs === null ? path.join(ici, 'memstick') : ailleurs.replace(/^\ufeff/, '').trim() || path.join(documents, 'PPSSPP');
}
const psp = (exe, documents) => path.join(dossier(exe, documents), 'PSP');

// Numéro du jeu (ULUS10160), lu dans le petit fichier d'identité du disque. Introuvable dans une image compressée.
function serie(jeu) {
  try {
    const h = fs.openSync(jeu, 'r');
    try {
      const b = Buffer.alloc(2 << 20), n = fs.readSync(h, b, 0, b.length, 0);
      const m = b.toString('latin1', 0, n).match(/([A-Z]{4})-(\d{5})\|[0-9A-F]{16}\|/);
      return m ? m[1] + m[2] : null;
    } finally { fs.closeSync(h); }
  } catch { return null; }
}

const MEMO = 'ppsspp-avant.json';
// Bornes d'une partie du fichier : [ligne du titre, ligne qui suit la dernière].
function bornes(lignes, partie) {
  const i = lignes.findIndex(l => l.replace(/^\ufeff/, '').trim() === `[${partie}]`);
  if (i < 0) return null;
  const j = lignes.findIndex((l, k) => k > i && l.startsWith('['));
  return [i, j < 0 ? lignes.length : j];
}
const ligneDe = (lignes, partie, cle) => { const b = bornes(lignes, partie); return b ? lignes.findIndex((l, k) => k > b[0] && k < b[1] && l.split('=')[0].trim() === cle) : -1; };
const valeur = (texte, partie, cle) => { const l = texte.split(/\r?\n/), k = ligneDe(l, partie, cle); return k < 0 ? null : l[k].slice(l[k].indexOf('=') + 1).trim(); };
// Une valeur nulle retire la ligne.
function ecrire(texte, partie, cle, v) {
  const nl = texte.includes('\r\n') ? '\r\n' : '\n', l = texte.split(/\r?\n/), k = ligneDe(l, partie, cle), ligne = `${cle} = ${v}`;
  if (k >= 0) { if (v === null) l.splice(k, 1); else l[k] = ligne; } else if (v !== null) { const b = bornes(l, partie); if (!b) return texte; l.splice(b[0] + 1, 0, ligne); }
  return l.join(nl);
}
// Les réglages de la personne sont notés avant la partie, puis remis, sauf ceux qu'elle a changés pendant.
function appliquer(exe, jeu, r, sortie, documents) {
  const v = { ...r.resolution && { InternalResolution: r.resolution }, ...r.fluidite && { VerticalSync: r.fluidite } };
  if (!Object.keys(v).length) return;
  const systeme = path.join(psp(exe, documents), 'SYSTEM'), id = serie(jeu), propre = id && path.join(systeme, `${id}_ppsspp.ini`);
  const f = propre && fs.existsSync(propre) ? propre : path.join(systeme, 'ppsspp.ini');
  let texte = lire(f);
  if (texte === null) return;
  const cles = Object.fromEntries(Object.entries(v).map(([cle, pose]) => [cle, { pose, avant: valeur(texte, 'Graphics', cle) }]));
  fs.writeFileSync(path.join(sortie, MEMO), JSON.stringify({ f, cles }));
  for (const [cle, x] of Object.entries(v)) texte = ecrire(texte, 'Graphics', cle, x);
  fs.writeFileSync(f, texte);
}
function rendre(sortie) {
  const memo = path.join(sortie, MEMO), brut = lire(memo);
  if (brut === null) return;
  try {
    const { f, cles } = JSON.parse(brut), avant = lire(f);
    let texte = avant;
    if (texte !== null) for (const [cle, c] of Object.entries(cles)) if (valeur(texte, 'Graphics', cle) === c.pose) texte = ecrire(texte, 'Graphics', cle, c.avant);
    if (texte !== avant) fs.writeFileSync(f, texte);
  } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  fs.rmSync(memo, { force: true });
}
module.exports = { psp, serie, appliquer, rendre };
