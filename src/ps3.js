// Lit le titre, l'icône et l'image de fond d'un jeu PS3, dans une ISO ou dans un dossier extrait.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const SECTEUR = 2048;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

function lecteurIso(fichier) {
  const fd = fs.openSync(fichier, 'r');
  const lire = (position, taille) => {
    const b = Buffer.alloc(taille);
    return b.subarray(0, fs.readSync(fd, b, 0, taille, position));
  };
  const entrees = (secteur, taille) => {
    const b = lire(secteur * SECTEUR, Math.min(taille, 1 << 20));
    const liste = [];
    for (let p = 0; p + 33 < b.length;) {
      const n = b[p];
      if (n < 34) { p = (Math.floor(p / SECTEUR) + 1) * SECTEUR; continue; } // fin de secteur
      if (p + n > b.length) break;
      liste.push({ nom: b.toString('latin1', p + 33, p + 33 + b[p + 32]).split(';')[0].toUpperCase(), secteur: b.readUInt32LE(p + 2), taille: b.readUInt32LE(p + 10) });
      p += n;
    }
    return liste;
  };
  const pvd = lire(16 * SECTEUR, SECTEUR);
  const valide = pvd.length === SECTEUR && pvd.toString('latin1', 1, 6) === 'CD001';
  const jeu = valide && entrees(pvd.readUInt32LE(158), pvd.readUInt32LE(166)).find(e => e.nom === 'PS3_GAME');
  const contenu = jeu ? entrees(jeu.secteur, jeu.taille) : [];
  return {
    lire: nom => { const e = contenu.find(x => x.nom === nom); return e && e.taille < 32 << 20 ? lire(e.secteur * SECTEUR, e.taille) : null; },
    dossiers: nom => { const e = contenu.find(x => x.nom === nom); return e ? entrees(e.secteur, e.taille).map(x => x.nom) : []; },
    fermer: () => fs.closeSync(fd),
  };
}

function lecteurDossier(dossier) {
  return {
    lire: nom => { try { return fs.readFileSync(path.join(dossier, 'PS3_GAME', nom)); } catch { return null; } },
    dossiers: nom => { try { return fs.readdirSync(path.join(dossier, 'PS3_GAME', nom)); } catch { return []; } },
    fermer() {},
  };
}

function lireSfo(b) {
  if (!b || b.length < 20 || b.readUInt32BE(0) !== 0x00505346) return null; // « \0PSF »
  const cles = b.readUInt32LE(8), donnees = b.readUInt32LE(12), n = b.readUInt32LE(16), r = {};
  for (let i = 0; i < n && 36 + i * 16 <= b.length; i++) {
    const e = 20 + i * 16, k = cles + b.readUInt16LE(e), d = donnees + b.readUInt32LE(e + 12);
    const cle = b.toString('utf8', k, b.indexOf(0, k));
    if (b.readUInt16LE(e + 2) === 0x0204) r[cle] = b.toString('utf8', d, d + b.readUInt32LE(e + 4)).replace(/\0.*$/s, '');
  }
  return r;
}

function infos(chemin, cache) {
  const s = fs.statSync(chemin);
  const cle = crypto.createHash('sha1').update(`${chemin}|${s.size}|${s.mtimeMs}`).digest('hex').slice(0, 20);
  const fiche = path.join(cache, `${cle}.json`);
  try { return JSON.parse(fs.readFileSync(fiche, 'utf8')); } catch { /* pas encore en cache */ }
  const l = s.isDirectory() ? lecteurDossier(chemin) : lecteurIso(chemin);
  try {
    const sfo = lireSfo(l.lire('PARAM.SFO'));
    const image = (nom, suffixe) => {
      const b = l.lire(nom);
      if (!b || !b.subarray(0, 4).equals(PNG)) return null;
      const f = path.join(cache, `${cle}-${suffixe}.png`);
      fs.writeFileSync(f, b);
      return pathToFileURL(f).href;
    };
    const r = { titre: sfo?.TITLE?.replace(/\s+/g, ' ').trim() || null, serie: sfo?.TITLE_ID || null, icone: image('ICON0.PNG', 'icone'), fond: image('PIC1.PNG', 'fond') };
    fs.writeFileSync(fiche, JSON.stringify(r));
    return r;
  } finally { l.fermer(); }
}

// Identifiants (NPWRxxxxx_xx) sous lesquels RPCS3 range les trophées du jeu.
function idTrophees(chemin) {
  const l = fs.statSync(chemin).isDirectory() ? lecteurDossier(chemin) : lecteurIso(chemin);
  try { return l.dossiers('TROPDIR').filter(n => /^[A-Z]{4}\d{5}_\d\d$/.test(n)); } finally { l.fermer(); }
}

module.exports = { lireSfo, infos, idTrophees };
