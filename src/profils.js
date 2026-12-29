// Chaque profil a ses propres sauvegardes. Celles d'origine des émulateurs restent au profil principal, à leur place.
// Pour un autre profil, elles sont mises de côté le temps de la partie, puis remises. Rien n'est jamais effacé.
const fs = require('node:fs');
const path = require('node:path');
const vita = require('./vita');
const { psp } = require('./ppsspp');

const COTE = '.borne-principal';
const existe = f => fs.existsSync(f);
const lister = d => { try { return fs.readdirSync(d); } catch { return []; } };
const valide = id => /^[a-z0-9]{1,40}$/i.test(id || '');

// Dossiers de sauvegardes de l'émulateur, qu'ils existent déjà ou non.
function racinePcsx2(exe, documents) {
  const ici = path.dirname(exe);
  return ['portable.txt', 'portable.ini'].some(f => existe(path.join(ici, f))) ? ici : path.join(documents, 'PCSX2');
}
function dossiers(moteur, exe, documents) {
  const ici = path.dirname(exe);
  if (moteur === 'rpcs3') return [path.join(ici, 'savestates')];
  if (moteur === 'pcsx2') {
    const racine = racinePcsx2(exe, documents);
    let ini = '';
    try { ini = fs.readFileSync(path.join(racine, 'inis', 'PCSX2.ini'), 'utf8'); } catch { /* premier lancement */ }
    const partie = ini.match(/^\[Folders\][^\[]*/m)?.[0] || '';
    return [['MemoryCards', 'memcards'], ['Savestates', 'sstates']].map(([cle, defaut]) => path.resolve(racine, partie.match(new RegExp(`^${cle}\\s*=\\s*(.+?)\\s*$`, 'm'))?.[1] || defaut));
  }
  if (moteur === 'azahar') {
    const racine = existe(path.join(ici, 'user')) ? path.join(ici, 'user') : path.join(process.env.APPDATA || ici, 'Azahar');
    const zero = '0'.repeat(32), sd = path.join(racine, 'sdmc', 'Nintendo 3DS', zero, zero), titres = path.join(sd, 'title');
    return [path.join(racine, 'states'), path.join(sd, 'extdata'), ...lister(titres).flatMap(h => lister(path.join(titres, h)).map(b => path.join(titres, h, b, 'data')))];
  }
  if (moteur === 'ppsspp') return ['SAVEDATA', 'PPSSPP_STATE'].map(d => path.join(psp(exe, documents), d));
  if (moteur === 'vita3k') return ['savedata', 'trophy'].map(d => path.join(vita.joueur(exe), d));
  if (moteur === 'eden') return [path.join(racineEden(ici), 'nand', 'user', 'save')];
  return [];
}
const racineEden = ici => existe(path.join(ici, 'user')) ? path.join(ici, 'user') : path.join(process.env.APPDATA || ici, 'eden');

// Dossier où l'émulateur enregistre pour le profil en cours. Pour la PS3, celui de son utilisateur.
function racineSauvegardes(moteur, exe, documents, { utilisateur, autres = [], retroarch } = {}) {
  if (moteur === 'rpcs3') {
    const homes = path.join(path.dirname(exe), 'dev_hdd0', 'home');
    const u = utilisateur || lister(homes).filter(n => /^\d{8}$/.test(n) && !autres.includes(n)).sort()[0];
    return u ? path.join(homes, u, 'savedata') : null;
  }
  if (moteur === 'azahar') return path.dirname(dossiers(moteur, exe, documents)[1]);
  if (moteur === 'retroarch') { const d = retroarch || path.join(path.dirname(exe), 'saves'); return existe(d) ? d : null; }
  return dossiers(moteur, exe, documents)[0] || null;
}

// Le témoin dit à qui sont les sauvegardes en place. Il survit à une coupure de courant.
const creer = (temoin, documents) => {
  const lire = () => { try { return JSON.parse(fs.readFileSync(temoin, 'utf8')); } catch { return null; } };
  const noter = o => { fs.writeFileSync(`${temoin}.tmp`, JSON.stringify(o)); fs.renameSync(`${temoin}.tmp`, temoin); };

  // Un dossier « mis de côté » à côté du sien veut toujours dire : la place est occupée par l'autre profil.
  function rendre() {
    const t = lire();
    if (!t) return;
    const l = dossiers(t.moteur, t.exe, documents);
    if (t.pris) {
      for (const d of l) if (existe(d) && !existe(d + COTE)) fs.mkdirSync(d + COTE);
      noter({ ...t, pris: false });
    }
    for (const d of l) {
      if (!existe(d + COTE)) continue;
      const sien = `${d}.borne-${t.profil}`;
      if (existe(d)) fs.renameSync(d, existe(sien) ? `${sien}-${Date.now()}` : sien);
      if (lister(d + COTE).length) fs.renameSync(d + COTE, d); else fs.rmdirSync(d + COTE);
    }
    fs.rmSync(temoin);
  }
  function prendre(moteur, exe, profil) {
    rendre();
    if (!valide(profil)) throw new Error('Profil invalide');
    const l = dossiers(moteur, exe, documents);
    if (!l.length) return;
    noter({ moteur, exe, profil, pris: false });
    try {
      for (const d of l) {
        const sien = `${d}.borne-${profil}`;
        if (existe(d)) fs.renameSync(d, d + COTE); else if (existe(path.dirname(d))) fs.mkdirSync(d + COTE);
        if (existe(sien)) fs.renameSync(sien, d);
      }
      noter({ moteur, exe, profil, pris: true });
    } catch (e) { rendre(); throw e; }
  }
  return { rendre, prendre, occupe: () => !!lire() };
};

// RPCS3 sait gérer plusieurs utilisateurs : sauvegardes et trophées sont séparés par son propre système.
function utilisateurPS3(exe, profil, connus) {
  const homes = path.join(path.dirname(exe), 'dev_hdd0', 'home');
  let n = connus[profil.id];
  if (!n) {
    const pris = new Set([...lister(homes), ...Object.values(connus)]);
    for (let i = 2; !n; i++) { const c = String(i).padStart(8, '0'); if (!pris.has(c)) n = c; }
  }
  for (const d of ['savedata', 'trophy', 'exdata']) fs.mkdirSync(path.join(homes, n, d), { recursive: true });
  const nom = path.join(homes, n, 'localusername');
  if (!existe(nom)) fs.writeFileSync(nom, ((profil.nom || '').normalize('NFD').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16)).padEnd(3, '_'));
  return n;
}
module.exports = { creer, dossiers, racinePcsx2, racineSauvegardes, utilisateurPS3, valide };
