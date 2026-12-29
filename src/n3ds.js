// Lit le titre et l'icône d'un jeu 3DS non chiffré (.cci, .3ds, .cxi), et corrige ceux qui se disent chiffrés à tort.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { pathToFileURL } = require('node:url');

const BLOC = 0x200, SMDH = 0x36c0;

function lireSmdh(fichier) {
  const fd = fs.openSync(fichier, 'r');
  const lire = (position, taille) => { const b = Buffer.alloc(taille); return b.subarray(0, fs.readSync(fd, b, 0, taille, position)); };
  try {
    let base = 0, tete = lire(0, BLOC);
    if (tete.toString('latin1', 0x100, 0x104) === 'NCSD') { base = tete.readUInt32LE(0x120) * BLOC; tete = lire(base, BLOC); }
    if (tete.length < BLOC || tete.toString('latin1', 0x100, 0x104) !== 'NCCH') return null; // chiffré, la table ci-dessous est illisible
    const exefs = base + tete.readUInt32LE(0x1a0) * BLOC, table = lire(exefs, BLOC);
    for (let i = 0; i < 10 && (i + 1) * 16 <= table.length; i++) {
      if (table.toString('latin1', i * 16, i * 16 + 8).replace(/\0.*$/s, '') !== 'icon') continue;
      const b = lire(exefs + BLOC + table.readUInt32LE(i * 16 + 8), SMDH);
      return b.length === SMDH && b.toString('latin1', 0, 4) === 'SMDH' ? b : null;
    }
    return null;
  } finally { fs.closeSync(fd); }
}

// Certaines copies sont en clair, mais leur en-tête les annonce encore chiffrées : les émulateurs les refusent.
// Rend la place de l'octet à corriger, ou null. Un contenu vraiment chiffré n'est jamais concerné.
function drapeauFaux(fichier) {
  const fd = fs.openSync(fichier, 'r');
  const lire = (p, n) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, p); return b; };
  try {
    let base = 0, t = lire(0, BLOC);
    if (t.toString('latin1', 0x100, 0x104) === 'NCSD') { base = t.readUInt32LE(0x120) * BLOC; t = lire(base, BLOC); }
    if (t.toString('latin1', 0x100, 0x104) !== 'NCCH' || t[0x18f] & 4) return null;
    const exefs = t.readUInt32LE(0x1a0) * BLOC, romfs = t.readUInt32LE(0x1b0) * BLOC;
    if (!exefs || !romfs || lire(base + exefs, 8).toString('latin1') !== '.code\0\0\0' || lire(base + romfs, 4).toString('latin1') !== 'IVFC') return null;
    return base + 0x18f;
  } finally { fs.closeSync(fd); }
}
// Le fichier de la personne n'est pas touché : l'émulateur reçoit un double qui ne prend pas de place (APFS), effacé après la partie.
function corriger(fichier, dossier) {
  const place = drapeauFaux(fichier);
  if (place === null) return null;
  fs.rmSync(dossier, { recursive: true, force: true });
  fs.mkdirSync(dossier, { recursive: true });
  const double = path.join(dossier, path.basename(fichier));
  try {
    fs.copyFileSync(fichier, double, fs.constants.COPYFILE_FICLONE_FORCE);
    fs.chmodSync(double, 0o600);
    const fd = fs.openSync(double, 'r+');
    try { const b = Buffer.alloc(1); fs.readSync(fd, b, 0, 1, place); b[0] |= 4; fs.writeSync(fd, b, 0, 1, place); } finally { fs.closeSync(fd); }
    return double;
  } catch (e) { fs.rmSync(dossier, { recursive: true, force: true }); throw e; }
}

// Identifiant du jeu : lisible même quand le reste est chiffré.
function idTitre(fichier) {
  const fd = fs.openSync(fichier, 'r');
  const lire = p => { const b = Buffer.alloc(BLOC); fs.readSync(fd, b, 0, BLOC, p); return b; };
  try {
    let t = lire(0);
    if (t.toString('latin1', 0x100, 0x104) === 'NCSD') t = lire(t.readUInt32LE(0x120) * BLOC);
    return t.toString('latin1', 0x100, 0x104) === 'NCCH' ? t.readBigUInt64LE(0x118).toString(16).toUpperCase().padStart(16, '0') : null;
  } finally { fs.closeSync(fd); }
}

function png(largeur, hauteur, rvb) {
  const bloc = (type, donnees) => {
    const b = Buffer.concat([Buffer.alloc(4), Buffer.from(type), donnees, Buffer.alloc(4)]);
    b.writeUInt32BE(donnees.length, 0);
    b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4);
    return b;
  };
  const lignes = Buffer.alloc((largeur * 3 + 1) * hauteur);
  for (let y = 0; y < hauteur; y++) rvb.copy(lignes, y * (largeur * 3 + 1) + 1, y * largeur * 3, (y + 1) * largeur * 3);
  const tete = Buffer.alloc(13);
  tete.writeUInt32BE(largeur, 0); tete.writeUInt32BE(hauteur, 4); tete.set([8, 2], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloc('IHDR', tete), bloc('IDAT', zlib.deflateSync(lignes)), bloc('IEND', Buffer.alloc(0))]);
}
function crc32(b) {
  let c = ~0;
  for (const o of b) { c ^= o; for (let i = 0; i < 8; i++) c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; }
  return ~c >>> 0;
}

// Icône 48 x 48 en RGB565, rangée par carrés de 8 x 8 dont les points suivent l'ordre de Morton.
function icone(smdh) {
  const rvb = Buffer.alloc(48 * 48 * 3);
  for (let i = 0; i < 48 * 48; i++) {
    const carre = i >> 6, m = i & 63;
    const x = (carre % 6) * 8 + (m & 1 | m >> 1 & 2 | m >> 2 & 4), y = Math.floor(carre / 6) * 8 + (m >> 1 & 1 | m >> 2 & 2 | m >> 3 & 4);
    const v = smdh.readUInt16LE(0x24c0 + i * 2);
    rvb.set([(v >> 11) * 255 / 31, (v >> 5 & 63) * 255 / 63, (v & 31) * 255 / 31].map(Math.round), (y * 48 + x) * 3);
  }
  return png(48, 48, rvb);
}
const nom = (smdh, langue) => smdh.toString('utf16le', 8 + langue * 0x200, 8 + langue * 0x200 + 0x80).replace(/\0.*$/s, '').replace(/\s+/g, ' ').trim();

function infos(chemin, cache) {
  const s = fs.statSync(chemin);
  const cle = crypto.createHash('sha1').update(`2|${chemin}|${s.size}|${s.mtimeMs}`).digest('hex').slice(0, 20);
  const fiche = path.join(cache, `${cle}.json`);
  try { return JSON.parse(fs.readFileSync(fiche, 'utf8')); } catch { /* pas encore en cache */ }
  const smdh = lireSmdh(chemin);
  let r = {};
  if (smdh) {
    const f = path.join(cache, `${cle}-icone.png`);
    fs.writeFileSync(f, icone(smdh));
    r = { titre: nom(smdh, 2) || nom(smdh, 1) || null, titreEn: nom(smdh, 1) || null, icone: pathToFileURL(f).href };
  }
  fs.writeFileSync(fiche, JSON.stringify(r));
  return r;
}
module.exports = { infos, idTitre, drapeauFaux, corriger };
