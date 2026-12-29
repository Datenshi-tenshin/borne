// Copie les sauvegardes d'un jeu après chaque partie et permet de revenir à l'une d'elles.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const GARDEES = 10;
const lister = d => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(e => !e.name.includes('.borne-')); } catch { return []; } };
const noms = d => lister(d).map(e => e.name);

// Tout ce qu'un émulateur peut enregistrer, élément par élément : un dossier de sauvegarde, une carte mémoire...
function elements(moteur, racine) {
  if (moteur === 'azahar') {
    const sous = (d, f) => noms(path.join(racine, d)).flatMap(a => noms(path.join(racine, d, a)).map(b => f(path.join(d, a, b))));
    return [...sous('title', x => path.join(x, 'data')), ...sous('extdata', x => x)].filter(r => fs.existsSync(path.join(racine, r)));
  }
  if (moteur === 'eden') return noms(racine).flatMap(a => noms(path.join(racine, a)).flatMap(b => noms(path.join(racine, a, b)).map(c => path.join(a, b, c))));
  if (moteur === 'retroarch') return fichiers(racine);
  return noms(racine);
}
const fichiers = (d, base = '') => lister(d).flatMap(e => e.isDirectory() ? fichiers(path.join(d, e.name), path.join(base, e.name)) : [path.join(base, e.name)]);
function empreinte(chemin) {
  let s;
  try { s = fs.statSync(chemin); } catch { return null; }
  if (!s.isDirectory()) return `${s.size}|${s.mtimeMs}`;
  return fichiers(chemin).map(f => { const x = fs.statSync(path.join(chemin, f)); return `${f}|${x.size}|${x.mtimeMs}`; }).join('\n') || 'vide';
}
const etat = (moteur, racine) => new Map(elements(moteur, racine).map(r => [r, empreinte(path.join(racine, r))]));

const creer = dossier => {
  const du = (profil, jeu) => path.join(dossier, profil || 'commun', crypto.createHash('sha1').update(jeu).digest('hex').slice(0, 16));
  const lire = (d, nom) => { try { return { ...JSON.parse(fs.readFileSync(path.join(d, nom, 'infos.json'), 'utf8')), id: nom }; } catch { return null; } };
  const liste = (profil, jeu) => { const d = du(profil, jeu); return noms(d).map(n => /^\d+$/.test(n) && lire(d, n)).filter(Boolean).sort((a, b) => b.id - a.id); };

  // infos.json est écrit en dernier : une copie interrompue n'est jamais proposée.
  function garder(profil, jeu, racine, rels, infos) {
    const d = du(profil, jeu);
    let n = Date.now();
    while (fs.existsSync(path.join(d, String(n)))) n++;
    const ici = path.join(d, String(n));
    fs.mkdirSync(ici, { recursive: true });
    const pieces = rels.map((rel, i) => {
      const la = path.join(racine, rel);
      if (!fs.existsSync(la)) return { rel, absent: true };
      fs.cpSync(la, path.join(ici, String(i)), { recursive: true, preserveTimestamps: true });
      return { rel };
    });
    fs.writeFileSync(path.join(ici, 'infos.json'), JSON.stringify({ ...infos, jeu, pieces }));
    for (const v of liste(profil, jeu).slice(GARDEES)) fs.rmSync(path.join(d, v.id), { recursive: true, force: true });
    return String(n);
  }
  const suivis = (profil, jeu) => [...new Set(liste(profil, jeu).flatMap(c => c.pieces.map(p => p.rel)))];

  // Avant la partie : la toute première fois, tout est mis de côté, car on ne sait pas encore ce que le jeu enregistre.
  function avant(moteur, racine, profil, jeu) {
    const depart = etat(moteur, racine), attente = path.join(du(profil, jeu), 'avant');
    fs.rmSync(attente, { recursive: true, force: true });
    const premiere = !liste(profil, jeu).length;
    if (premiere) for (const r of depart.keys()) fs.cpSync(path.join(racine, r), path.join(attente, r), { recursive: true, preserveTimestamps: true });
    return { moteur, racine, profil, jeu, depart, attente, premiere };
  }
  function apres(s, secondes) {
    try {
      const fin = etat(s.moteur, s.racine);
      const changes = [...new Set([...s.depart.keys(), ...fin.keys()])].filter(r => s.depart.get(r) !== fin.get(r));
      if (!changes.length) return null;
      if (s.premiere) garder(s.profil, s.jeu, s.attente, changes, { genre: 'avant' });
      return garder(s.profil, s.jeu, s.racine, [...new Set([...suivis(s.profil, s.jeu), ...changes])], { genre: 'partie', secondes });
    } finally { fs.rmSync(s.attente, { recursive: true, force: true }); }
  }
  // L'état actuel est copié d'abord : un retour en arrière peut toujours être annulé.
  function remettre(racine, profil, jeu, id) {
    const c = liste(profil, jeu).find(x => x.id === id);
    if (!c) throw new Error('Copie introuvable');
    const source = path.join(du(profil, jeu), id), prets = [];
    for (const [i, p] of c.pieces.entries()) {
      const la = path.resolve(racine, p.rel), neuf = `${la}.borne-neuf`;
      if (!la.startsWith(path.resolve(racine) + path.sep)) throw new Error('Copie invalide');
      fs.rmSync(neuf, { recursive: true, force: true });
      if (!p.absent) fs.cpSync(path.join(source, String(i)), neuf, { recursive: true, preserveTimestamps: true });
      prets.push([la, neuf, p.absent]);
    }
    garder(profil, jeu, racine, c.pieces.map(p => p.rel), { genre: 'retour' });
    for (const [la, neuf, absent] of prets) {
      const vieux = `${la}.borne-vieux`;
      fs.rmSync(vieux, { recursive: true, force: true });
      if (fs.existsSync(la)) fs.renameSync(la, vieux);
      if (!absent) fs.renameSync(neuf, la);
      fs.rmSync(vieux, { recursive: true, force: true });
    }
  }
  return { avant, apres, liste, remettre };
};
module.exports = { creer, elements };
