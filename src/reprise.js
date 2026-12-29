// Reprise instantanée : garde l'état d'une partie mise en veille, par profil et par jeu, et le recharge au lancement.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { dossiers } = require('./profils');
const { mac } = require('./donnees');

// Fichier d'état que chaque émulateur écrit, et rang de son dossier dans profils.dossiers().
// « cote » : fichiers de la personne à mettre de côté pendant la mise en veille, car l'émulateur écrirait dessus.
const MOTEURS = {
  pcsx2: { motif: /\.resume\.p2s$/i, rang: 1 },
  rpcs3: { motif: /\.SAVESTAT(\.zst|\.gz)?$/i, rang: 0 },
  azahar: { motif: /\.00\.cst$/i, rang: 0, cote: /\.00\.cst$/i },
  ppsspp: { motif: /(?<!undo)\.ppst$/i, rang: 1, cote: /\.(ppst|jpg)$/i },
};
const COTE = '.borne-avant';
const existe = f => fs.existsSync(f);
function deplacer(de, vers) {
  try { fs.renameSync(de, vers); } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    fs.copyFileSync(de, vers);
    fs.rmSync(de);
  }
}
function fichiers(dossier) {
  let l;
  try { l = fs.readdirSync(dossier, { withFileTypes: true }); } catch { return []; }
  return l.flatMap(e => (e.isDirectory() ? fichiers(path.join(dossier, e.name)) : [path.join(dossier, e.name)]));
}
const trace = f => { try { const s = fs.statSync(f); return `${s.mtimeMs}:${s.size}`; } catch { return ''; } };

function creer(base, documents) {
  const place = (profil, jeu) => path.join(base, profil, crypto.createHash('sha1').update(jeu).digest('hex').slice(0, 16));
  function lire(d) {
    try {
      const i = JSON.parse(fs.readFileSync(path.join(d, 'infos.json'), 'utf8')), etat = path.join(d, path.basename(i.fichier));
      return existe(etat) ? { ...i, etat } : null;
    } catch { return null; }
  }
  const trouver = (profil, jeu, moteur) => { const r = lire(place(profil, jeu)); return r && (!moteur || r.moteur === moteur) ? r : null; };
  const oublier = (profil, jeu) => fs.rmSync(place(profil, jeu), { recursive: true, force: true });
  // Toutes les parties en veille d'un profil : { jeu: { date, moteur } }.
  function liste(profil) {
    if (!profil) return {};
    let l = [];
    try { l = fs.readdirSync(path.join(base, profil)); } catch { /* aucune */ }
    return Object.fromEntries(l.map(n => lire(path.join(base, profil, n))).filter(Boolean).map(i => [i.jeu, { date: i.date, moteur: i.moteur }]));
  }

  // Emplacements d'Azahar et de PPSSPP : ceux de la personne sont mis de côté, puis remis à leur place.
  function rendreCote(dossier) {
    for (const f of fichiers(dossier).filter(f => f.endsWith(COTE))) {
      const vrai = f.slice(0, -COTE.length);
      fs.rmSync(vrai, { force: true });
      fs.renameSync(f, vrai);
    }
  }
  const mettreCote = (dossier, cote) => { for (const f of fichiers(dossier).filter(f => cote.test(f))) fs.renameSync(f, f + COTE); };

  // Avant le lancement, une fois les sauvegardes du profil en place. Rend le suivi de la partie, ou null si l'émulateur ne sait pas faire.
  function preparer(moteur, exe, jeu, profil, args, normal) {
    const m = MOTEURS[moteur];
    // Sur Mac, seul PCSX2 garde sa partie sans qu'on lui envoie de touches.
    if (!m || !profil || (mac() && moteur !== 'pcsx2')) return null;
    const dossier = dossiers(moteur, exe, documents)[m.rang];
    if (m.cote) rendreCote(dossier);
    const r = normal ? null : trouver(profil, jeu, moteur), s = { moteur, dossier, jeu, profil, reprise: !!r, chargee: moteur !== 'azahar' };
    if (r && moteur === 'pcsx2') args.splice(args.indexOf('--'), 0, '-statefile', r.etat);
    if (r && moteur === 'rpcs3') args.splice(args.lastIndexOf(jeu), 1, '--savestate', r.etat);
    if (r && moteur === 'ppsspp') args.splice(args.lastIndexOf(jeu), 0, `--state=${r.etat}`);
    if (r && moteur === 'azahar') {
      fs.mkdirSync(dossier, { recursive: true });
      s.pose = path.join(dossier, r.fichier);
      if (existe(s.pose)) fs.renameSync(s.pose, s.pose + COTE);
      fs.copyFileSync(r.etat, s.pose);
    }
    s.avant = new Map(fichiers(dossier).map(f => [f, trace(f)]));
    return s;
  }
  // La copie posée dans l'emplacement 0 n'a plus d'utilité une fois chargée.
  function retirer(s) {
    if (!s.pose) return;
    fs.rmSync(s.pose, { force: true });
    s.pose = null;
    rendreCote(s.dossier);
  }
  // Juste avant de demander l'état à l'émulateur.
  function demander(s) {
    const { cote } = MOTEURS[s.moteur];
    if (cote) { retirer(s); mettreCote(s.dossier, cote); }
    s.avant = new Map(fichiers(s.dossier).map(f => [f, trace(f)]));
  }
  const nouveau = s => fichiers(s.dossier).filter(f => MOTEURS[s.moteur].motif.test(f) && s.avant.get(f) !== trace(f) && fs.statSync(f).size)
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || null;
  function annuler(s) {
    const { cote } = MOTEURS[s.moteur];
    if (!cote) return;
    // Ce que l'émulateur a écrit depuis la demande n'est pas à la personne.
    for (const f of fichiers(s.dossier)) if (cote.test(f) && !s.avant.has(f)) fs.rmSync(f);
    rendreCote(s.dossier);
  }

  // Émulateur fermé : range le nouvel état, ou oublie l'ancien s'il a été dépassé. Rend vrai si une partie vient d'être gardée.
  function finir(s, { secondes, plantage, veille }) {
    let garde = false;
    if (s.moteur === 'azahar' && s.pose) retirer(s);
    const f = veille || s.moteur === 'pcsx2' ? nouveau(s) : null;
    if (f) {
      const d = place(s.profil, s.jeu), neuf = `${d}.neuf`;
      fs.rmSync(neuf, { recursive: true, force: true });
      fs.mkdirSync(neuf, { recursive: true });
      deplacer(f, path.join(neuf, path.basename(f)));
      fs.writeFileSync(path.join(neuf, 'infos.json'), JSON.stringify({ jeu: s.jeu, moteur: s.moteur, fichier: path.basename(f), date: Date.now() }));
      fs.rmSync(d, { recursive: true, force: true });
      fs.renameSync(neuf, d);
      garde = true;
    } else if (!veille && !plantage && secondes >= 60 && (!s.reprise || s.chargee)) oublier(s.profil, s.jeu);
    if (veille) annuler(s); else if (MOTEURS[s.moteur].cote) rendreCote(s.dossier);
    return garde;
  }
  return { preparer, retirer, demander, nouveau, annuler, finir, liste, trouver, oublier };
}
module.exports = { creer, MOTEURS, trace };
