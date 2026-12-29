// Recherche des jeux et des moteurs sur le disque. Aucun lien avec Electron : testable avec node --test.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const ps3 = require('./ps3');
const n3ds = require('./n3ds');
const vita = require('./vita');

const SYSTEMES = require('./systemes.json');
const APPS = require('./applications.json');
const IMAGES = ['png', 'jpg', 'jpeg', 'webp'];
const LIBRETRO_EXT = { win32: 'dll', darwin: 'dylib' }[process.platform] || 'so';

const lister = d => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
const existe = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const extension = n => path.extname(n).slice(1).toLowerCase();

function titre(fichier) {
  let t = fichier.replace(/_/g, ' ');
  const disque = t.match(/\((dis[ck] \d+)/i);
  t = t.replace(/\s*[([][^)\]]*[)\]]/g, '').trim();
  t = t.replace(/^(.+), (The|A|An|Le|La|Les|L')(?= - |$)/i, (_, a, b) => `${b} ${a}`);
  if (disque) t += ` (${disque[1].toLowerCase().replace(/dis[ck]/, 'disque')})`;
  return t || fichier;
}

// Les pistes citées par un .cue/.gdi et les disques cités par un .m3u ne sont pas des jeux à part.
function fichiersCites(fichier) {
  let texte;
  try { texte = fs.readFileSync(fichier, 'utf8'); } catch { return []; }
  const dir = path.dirname(fichier);
  const noms = {
    cue: () => [...texte.matchAll(/^\s*FILE\s+(?:"([^"]+)"|(\S+))/gim)].map(m => m[1] || m[2]),
    gdi: () => [...texte.matchAll(/^\s*\d+\s+\d+\s+\d+\s+\d+\s+(?:"([^"]+)"|(\S+))/gm)].map(m => m[1] || m[2]),
    m3u: () => texte.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')),
  }[extension(fichier)]();
  return noms.map(n => path.resolve(dir, n).toLowerCase());
}

function scannerSysteme(systeme, racine) {
  const fichiers = [];
  const images = new Map();
  const visiter = (dir, niveau) => {
    const entrees = lister(dir);
    if (systeme.dossierJeu && entrees.some(e => e.isDirectory() && e.name === systeme.dossierJeu)) {
      fichiers.push({ chemin: dir, nom: path.basename(dir) });
      return;
    }
    for (const e of entrees) {
      if (e.name.startsWith('.')) continue;
      const chemin = path.join(dir, e.name);
      if (e.isDirectory()) { if (niveau < 4) visiter(chemin, niveau + 1); continue; }
      const ext = extension(e.name);
      const nom = path.basename(e.name, path.extname(e.name));
      if (IMAGES.includes(ext)) images.set(nom.toLowerCase(), chemin);
      else if (systeme.ext.includes(ext)) fichiers.push({ chemin, nom });
    }
  };
  visiter(racine, 0);
  const cites = new Set();
  for (const f of fichiers) if (['cue', 'gdi', 'm3u'].includes(extension(f.chemin))) fichiersCites(f.chemin).forEach(c => cites.add(c));
  return fichiers.filter(f => !cites.has(f.chemin.toLowerCase())).map(f => {
    const image = images.get(f.nom.toLowerCase());
    return { id: f.chemin, titre: titre(f.nom), systeme: systeme.id, image: image ? pathToFileURL(image).href : null };
  });
}

const parNom = nom => SYSTEMES.find(s => s.id === nom || s.alias?.includes(nom));

// Une source est un fichier ou un dossier lié à une console, ou un dossier rangé par console (systeme absent).
function scanner(sources, cache, vita3k) {
  const jeux = new Map();
  const ajouter = liste => { for (const j of liste) if (!jeux.has(j.id)) jeux.set(j.id, j); };
  for (const { chemin, systeme } of sources) {
    const s = systeme && parNom(systeme);
    if (s && existe(chemin)) ajouter(scannerSysteme(s, path.dirname(chemin)).filter(j => j.id === chemin));
    else if (s) ajouter(scannerSysteme(s, chemin));
    else for (const d of lister(chemin).filter(e => e.isDirectory())) {
      const sd = parNom(d.name.toLowerCase());
      if (sd) ajouter(scannerSysteme(sd, path.join(chemin, d.name)));
    }
  }
  for (const j of jeux.values()) if (j.systeme === 'ps3' && cache) {
    try {
      const i = ps3.infos(j.id, cache);
      j.titre = i.titre || j.titre;
      j.image = j.image || i.icone;
      j.fond = i.fond;
      j.serie = i.serie;
    } catch { /* image illisible : on garde le nom du fichier */ }
  }
  for (const j of jeux.values()) if (j.systeme === '3ds' && cache) {
    try {
      const i = n3ds.infos(j.id, cache);
      j.titre = i.titre || j.titre;
      j.titreEn = i.titreEn;
      j.icone = i.icone;
    } catch { /* fichier illisible : on garde son nom */ }
  }
  if (vita3k) ajouter(vita.jeux(vita3k));
  return [...jeux.values()].sort((a, b) => a.titre.localeCompare(b.titre, 'fr', { numeric: true }));
}

const motif = m => new RegExp('^' + m.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');

function trouverDans(dir, motifs, niveau) {
  const entrees = lister(dir);
  for (const m of motifs) {
    const e = entrees.find(x => !x.isDirectory() && motif(m).test(x.name));
    if (e) return path.join(dir, e.name);
  }
  if (niveau > 0) for (const e of entrees) if (e.isDirectory()) {
    const r = trouverDans(path.join(dir, e.name), motifs, niveau - 1);
    if (r) return r;
  }
  return null;
}

// Ordre : chemin choisi par l'utilisateur, dossier « Emulateurs », emplacements courants, PATH.
function trouverApp(id, { dossierMoteurs, choix = {} }) {
  if (choix[id] && existe(choix[id])) return choix[id];
  const app = APPS[id];
  const motifs = process.platform === 'win32' ? app.exe : app.unix;
  const local = trouverDans(dossierMoteurs, motifs, 3);
  if (local) return local;
  const connus = process.platform === 'win32'
    ? app.chemins.map(c => c.replace(/%([^%]+)%/g, (_, v) => process.env[v] || '?')) : [];
  for (const d of [...connus, ...(process.env.PATH || '').split(path.delimiter).filter(Boolean)]) {
    const r = trouverDans(d, motifs, 0);
    if (r) return r;
  }
  return null;
}

function trouverCoeur(nom, retroarch) {
  const dossiers = [path.join(path.dirname(retroarch), 'cores')];
  if (process.platform === 'win32') dossiers.push(path.join(process.env.APPDATA || '', 'RetroArch', 'cores'));
  else dossiers.push(path.join(process.env.HOME || '', '.config/retroarch/cores'), '/usr/lib/libretro', '/usr/lib/x86_64-linux-gnu/libretro');
  return dossiers.map(d => path.join(d, `${nom}_libretro.${LIBRETRO_EXT}`)).find(existe) || null;
}

// Pour chaque console : le premier moteur prêt, sinon ce qui manque.
function etatMoteurs(options) {
  const apps = {};
  const app = id => (id in apps ? apps[id] : (apps[id] = trouverApp(id, options)));
  return SYSTEMES.map(s => {
    let pret = null;
    for (const m of s.moteurs) {
      const [type, nom] = m.split(':');
      if (type === 'systeme') pret = { type, nom: 'Windows' };
      else if (type === 'app' && app(nom)) pret = { type, id: nom, nom: APPS[nom].nom, exe: app(nom) };
      else if (type === 'core' && app('retroarch')) {
        const coeur = trouverCoeur(nom, app('retroarch'));
        if (coeur) pret = { type, id: 'retroarch', nom: `RetroArch, cœur ${nom}`, exe: app('retroarch'), coeur };
      }
      if (pret) break;
    }
    const [type, nom] = s.moteurs[0].split(':');
    const appId = type === 'app' ? nom : 'retroarch';
    const conseil = type === 'systeme' ? null : {
      id: appId, nom: APPS[appId].nom, site: APPS[appId].site,
      coeur: type === 'core' ? nom : null, installe: !!app(appId),
    };
    return { id: s.id, nom: s.nom, teinte: s.teinte, support: s.support, installes: !!s.installes, note: s.note || null, pret, conseil };
  });
}

function commande(moteur, jeu, configRetroarch) {
  if (moteur.type === 'core') {
    return [moteur.exe, ['-L', moteur.coeur, '--appendconfig', configRetroarch, '--fullscreen', '--verbose', jeu]];
  }
  return [moteur.exe, APPS[moteur.id].args.map(a => a.replace('{jeu}', () => jeu).replace('{nom}', () => path.basename(jeu)))];
}

module.exports = { SYSTEMES, APPS, scanner, etatMoteurs, commande, titre };
