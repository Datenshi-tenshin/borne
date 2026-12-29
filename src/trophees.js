// Lit les trophées d'un jeu PS3 dans les fichiers que RPCS3 tient à jour (lecture seule).
const fs = require('node:fs');
const path = require('node:path');
const donnees = require('./donnees');

const RANGS = { 1: 'platine', 2: 'or', 3: 'argent', 4: 'bronze' };
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const texte = s => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITES[e]).trim();

// TROPUSR.DAT : table 4 = rang de chaque trophée, table 6 = obtenu ou non.
function lireEtat(b) {
  if (b.length < 48 || b.readUInt32BE(0) !== 0x818f54ad) return null;
  const rangs = new Map(), obtenus = new Set();
  for (let t = 0; t < b.readUInt32BE(8); t++) {
    const h = 48 + t * 32, type = b.readUInt32BE(h), taille = b.readUInt32BE(h + 4) + 16, n = b.readUInt32BE(h + 12), debut = Number(b.readBigUInt64BE(h + 16));
    for (let i = 0; i < n; i++) {
      const e = debut + i * taille + 16;
      if (type === 4) rangs.set(b.readUInt32BE(e), RANGS[b.readUInt32BE(e + 4)]);
      if (type === 6 && b.readUInt32BE(e + 4)) obtenus.add(b.readUInt32BE(e));
    }
  }
  return { rangs, obtenus };
}

function trophees(exe, identifiants, choisi = () => true) {
  const homes = path.join(donnees.rpcs3(exe), 'dev_hdd0', 'home');
  let utilisateurs;
  try { utilisateurs = fs.readdirSync(homes).filter(choisi); } catch { return null; }
  for (const u of utilisateurs) for (const id of identifiants) {
    const d = path.join(homes, u, 'trophy', id);
    try {
      const etat = lireEtat(fs.readFileSync(path.join(d, 'TROPUSR.DAT')));
      if (!etat) continue;
      const noms = new Map([...fs.readFileSync(path.join(d, 'TROPCONF.SFM'), 'utf8').matchAll(/<trophy id="(\d+)"([^>]*)>\s*<name>([^<]*)<\/name>\s*<detail>([^<]*)<\/detail>/g)]
        .map(m => [+m[1], { nom: texte(m[3]), detail: texte(m[4]), cache: /hidden="yes"/.test(m[2]) }]));
      const liste = [...etat.rangs].map(([n, rang]) => ({ rang, obtenu: etat.obtenus.has(n), ...(noms.get(n) || { nom: `Trophée ${n + 1}`, detail: '' }) }));
      const compte = { platine: 0, or: 0, argent: 0, bronze: 0 };
      for (const t of liste) if (t.obtenu && t.rang) compte[t.rang]++;
      return { liste, compte };
    } catch { /* pas encore de trophées pour cet utilisateur */ }
  }
  return null;
}
module.exports = { trophees };
