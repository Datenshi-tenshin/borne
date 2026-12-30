const { app, net, systemPreferences, nativeImage, BrowserWindow, desktopCapturer, screen, ipcMain, dialog, shell, session, Menu } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL, fileURLToPath } = require('node:url');
const B = require('./bibliotheque');
const F = require('./fenetres');
const { profilManette } = require('./rpcs3');
const manettes = require('./manettes');
const { idTrophees } = require('./ps3');
const { trophees } = require('./trophees');
const jaquettes = require('./jaquettes');
const P = require('./profils');
const image = require('./image');
const { idTitre, corriger } = require('./n3ds');
const { explorer } = require('./explorer');
const C = require('./copies');
const maj = require('./maj');
const R = require('./reprise');
const vita = require('./vita');
const versions = require('./versions');
const { volume } = require('./volume');
const os = require('node:os');
const { petit } = require('../ui/reglagesjeu');

const MAC = process.platform === 'darwin';

// Sans cela, Windows met Borne en veille derrière un jeu en plein écran et le bouton PS n'arrive plus.
app.commandLine.appendSwitch('disable-features', MAC ? 'MacWebContentsOcclusion' : 'CalculateNativeWinOcclusion');

const RACINE = require('./racine');
const JEUX = path.join(RACINE, 'Jeux');
const IMAGES = path.join(RACINE, 'Images');
const FONDS = path.join(RACINE, 'Fonds');
const ASSOCIEES = path.join(RACINE, 'images.json');
const DECORS = path.join(RACINE, 'fonds-jeux.json');
const CAPTURES = path.join(RACINE, 'Captures');
const MOTEURS = path.join(RACINE, 'Emulateurs');
const CACHE = path.join(RACINE, '.cache');
const CONFIG = path.join(RACINE, 'config.json');
const PROFILS = path.join(RACINE, 'profils.json');
const SAUVEGARDES = path.join(RACINE, 'Sauvegardes');
const PAGE = path.join(__dirname, '..', 'ui', 'index.html');
if (process.env.BORNE_DOSSIER) app.setPath('userData', path.join(RACINE, '.navigateur'));

// Réglages imposés à RetroArch le temps d'une partie, sans toucher à sa propre configuration.
const RETROARCH_CFG = `video_fullscreen = "true"
input_quit_gamepad_combo = "4"
input_menu_toggle_gamepad_combo = "2"
confirm_quit = "false"
quit_press_twice = "false"
config_save_on_exit = "false"
`;

let images = {}, decors = {}, recherche = null;
let profil = { id: null, nom: '' };
const echange = P.creer(path.join(RACINE, 'sauvegardes-en-place.json'), app.getPath('documents'));
const copies = C.creer(path.join(SAUVEGARDES, 'copies'));
const reprises = R.creer(path.join(SAUVEGARDES, 'reprises'), app.getPath('documents'));
let win, enCours = null, enPause = false, partie = null, derniereImage = null, jeux = [], systemes = [], config;

function lire(fichier, defaut) {
  let texte;
  try { texte = fs.readFileSync(fichier, 'utf8'); } catch { return defaut; }
  try { return { ...defaut, ...JSON.parse(texte) }; } catch {
    // Fichier abîmé (édité à la main) : on le garde de côté au lieu de l'écraser.
    fs.copyFileSync(fichier, `${fichier}.abime`);
    return defaut;
  }
}
function ecrire(fichier, objet) {
  fs.writeFileSync(`${fichier}.tmp`, JSON.stringify(objet, null, 2));
  fs.renameSync(`${fichier}.tmp`, fichier);
}

function preparer() {
  for (const s of B.SYSTEMES) fs.mkdirSync(path.join(JEUX, s.id), { recursive: true });
  fs.mkdirSync(MOTEURS, { recursive: true });
  fs.mkdirSync(CACHE, { recursive: true });
  config = lire(CONFIG, { sources: [], moteurs: {}, pleinEcran: true });
  if (!fs.existsSync(CONFIG)) ecrire(CONFIG, config);
  images = lire(ASSOCIEES, {});
  decors = lire(DECORS, {});
  fs.writeFileSync(path.join(RACINE, 'retroarch-borne.cfg'), RETROARCH_CFG);
}

// Propre à ce PC, et non au profil : la même personne peut jouer sur une machine puissante et sur une petite.
const performances = () => { const performances = config.performances || 'auto'; return { performances, leger: petit(performances, os.cpus().length) }; };

function analyser() {
  systemes = B.etatMoteurs({ dossierMoteurs: MOTEURS, choix: config.moteurs });
  jeux = B.scanner([{ chemin: JEUX }, ...config.sources], CACHE, systemes.find(s => s.id === 'psvita').pret?.exe);
  if (MAC) for (const pret of systemes.flatMap(s => s.prets)) {
    const reglable = pret.id !== 'pcsx2' || image.accepteReglages(pret.exe);
    Object.assign(pret, { sansImage: !reglable, sansVeille: pret.id !== 'pcsx2' || !reglable });
  }
  jeux.forEach(habiller);
  choisirMoteurs();
  const perdus = Object.keys(config.moteurs).filter(id => B.APPS[id] && !fs.existsSync(config.moteurs[id]));
  return { jeux, systemes, perdus, dossierJeux: JEUX, sources: config.sources, pleinEcran: config.pleinEcran, ...performances() };
}

// Un jeu DS s'ouvre avec le cœur où se trouve sa partie, et un émulateur peut être choisi à la main pour chaque jeu.
function moteurDe(jeu) {
  const s = systemes.find(x => x.id === jeu.systeme), ra = s.prets.find(p => p.id === 'retroarch');
  const racine = ra && s.prets.length > 1 ? racineSauvegardes(ra) : null;
  return B.moteurPour(s, jeu.id, config.moteurParJeu?.[jeu.id], racine);
}
function choisirMoteurs() { for (const j of jeux) { j.moteur = moteurDe(j)?.cle || null; j.moteurChoisi = config.moteurParJeu?.[j.id] || null; } }

// Le premier profil garde les sauvegardes, captures et connexions qui existaient avant les autres.
function suivreProfils(p) {
  const actif = p?.liste?.find(x => x.id === p.actif);
  profil = { id: P.valide(actif?.id) ? actif.id : null, nom: String(actif?.nom || '') };
  if (!config.principal && p?.liste?.[0]) { config.principal = p.liste[0].id; ecrire(CONFIG, config); }
}
const autre = p => !!p.id && p.id !== config.principal;
const partitionDe = p => `persist:navigateur${autre(p) ? `-${p.id}` : ''}`;
const capturesDe = p => autre(p) ? path.join(CAPTURES, p.id) : CAPTURES;
// Windows peut garder un fichier ouvert un instant après la fermeture d'un émulateur.
let rangement = Promise.resolve();
function rendreSauvegardes() {
  try { image.rendre(RACINE); } catch (e) { console.warn('Réglages Azahar :', e.message); }
  rangement = (async () => {
    for (let i = 0; i < 12; i++) {
      try { return echange.rendre(); } catch { await attendre(300); }
    }
  })();
  return rangement;
}

function envoyer(canal, donnees) { if (win && !win.isDestroyed()) win.webContents.send(canal, donnees); }

/* ---------- Images des jeux ---------- */
// Ordre : image choisie par la personne, image du jeu ou de son dossier, jaquette trouvée en ligne, petite icône du jeu.
function habiller(j) {
  if (!('origine' in j)) j.origine = j.image;
  const i = images[j.id], f = i?.fichier && path.join(IMAGES, i.fichier);
  const trouvee = f && fs.existsSync(f) ? `${pathToFileURL(f).href}?${i.date}` : null;
  j.choisie = !!(trouvee && i.choisie);
  j.image = (j.choisie && trouvee) || j.origine || trouvee || j.icone || null;
  j.pochette = !!trouvee && j.image === trouvee;
  // Fond : celui choisi par la personne, celui du jeu, celui trouvé en ligne.
  if (!('fondOrigine' in j)) j.fondOrigine = j.fond || null;
  const d = decors[j.id], fd = d?.fichier && path.join(IMAGES, d.fichier), enLigne = fd && fs.existsSync(fd) ? `${pathToFileURL(fd).href}?${d.date}` : null;
  j.fondChoisi = !!(enLigne && d.choisie);
  j.fond = (j.fondChoisi && enLigne) || j.fondOrigine || enLigne;
  j.fondPetit = j.fond === enLigne && !!d?.petit;
  return j;
}
function associer(j, octets, ext, choisie) {
  fs.mkdirSync(IMAGES, { recursive: true });
  const fichier = `${crypto.createHash('sha1').update(j.id).digest('hex').slice(0, 20)}${choisie ? '-choisie' : ''}.${ext}`;
  fs.writeFileSync(path.join(IMAGES, fichier), octets);
  images[j.id] = { fichier, choisie, date: Date.now() };
  ecrire(ASSOCIEES, images);
  return vueImage(habiller(j));
}
const vueImage = j => ({ id: j.id, image: j.image, pochette: j.pochette, choisie: j.choisie, fond: j.fond, fondPetit: j.fondPetit, fondChoisi: j.fondChoisi });
function associerFond(j, octets, ext, choisie) {
  fs.mkdirSync(IMAGES, { recursive: true });
  const fichier = `${crypto.createHash('sha1').update(j.id).digest('hex').slice(0, 20)}-fond${choisie ? '-choisi' : ''}.${ext}`;
  fs.writeFileSync(path.join(IMAGES, fichier), octets);
  decors[j.id] = { fichier, choisie, date: Date.now(), petit: nativeImage.createFromBuffer(octets).getSize().width < 900 && !['webp', 'gif'].includes(ext) };
  ecrire(DECORS, decors);
  return vueImage(habiller(j));
}
async function fondJeu(id, source, chemin) {
  const j = jeux.find(x => x.id === id);
  if (!j) return null;
  if (source === 'origine') {
    if (decors[id]?.fichier) fs.rmSync(path.join(IMAGES, decors[id].fichier), { force: true });
    delete decors[id];
    ecrire(DECORS, decors);
    return vueImage(habiller(j));
  }
  const r = source === 'fichier' ? await choisirFichierImage(`Fond de ${j.titre}`, chemin) : { f: fichierMontre(source) };
  if (!r?.f) return r?.erreur ? r : null;
  return associerFond(j, fs.readFileSync(r.f), path.extname(r.f).slice(1).toLowerCase(), true);
}

// Un jeu après l'autre, sans bloquer l'interface. Un jeu introuvable n'est redemandé qu'une semaine plus tard.
function chercherJaquettes(tout) {
  recherche ??= (async () => {
    let trouvees = 0, panne = null;
    for (const j of jeux) {
      if (j.origine || j.pochette || !jaquettes.DEPOTS[j.systeme]) continue;
      if (!tout && images[j.id]?.absente > Date.now() - 7 * 864e5) continue;
      try {
        const r = await jaquettes.chercher(j, CACHE, net.fetch);
        if (r) {
          const image = nativeImage.createFromBuffer(r.octets), petite = image.getSize().height > 700 ? image.resize({ height: 700, quality: 'best' }) : image;
          if (petite.isEmpty()) continue;
          envoyer('jaquette', associer(jeux.find(x => x.id === j.id) || j, petite.toPNG(), 'png', false));
          trouvees++;
        } else { images[j.id] = { absente: Date.now() }; ecrire(ASSOCIEES, images); }
      } catch (e) { panne = e.message; break; }
    }
    for (const j of jeux) {
      if (j.fond || (!tout && decors[j.id]?.absente > Date.now() - 7 * 864e5)) continue;
      try {
        const r = await jaquettes.fond(j, CACHE, net.fetch);
        if (r) { envoyer('jaquette', associerFond(jeux.find(x => x.id === j.id) || j, r.octets, r.ext, false)); trouvees++; } else { decors[j.id] = { absente: Date.now() }; ecrire(DECORS, decors); }
      } catch (e) { panne = e.message; break; }
    }
    return { trouvees, panne, manquantes: jeux.filter(j => !j.image).length };
  })().finally(() => { recherche = null; });
  return recherche;
}

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' };
const typeImage = f => TYPES[path.extname(f).slice(1).toLowerCase()];
// Le fond choisi est copié : il reste même si l'original est déplacé ou supprimé.
const VIDEOS = ['mp4', 'webm', 'm4v'];
async function choisirFond(source, chemin) {
  let f;
  if (chemin) f = chemin;
  else if (source === 'fichier') {
    const r = await dialog.showOpenDialog(win, { title: "Fond d'écran", properties: ['openFile'], filters: [{ name: 'Images et vidéos', extensions: [...Object.keys(TYPES), ...VIDEOS] }] });
    f = !r.canceled && r.filePaths[0];
  } else f = fichierMontre(source);
  if (!f) return null;
  const ext = path.extname(f).slice(1).toLowerCase(), video = VIDEOS.includes(ext);
  if (!video && !TYPES[ext]) return { erreur: "Ce type de fichier ne peut pas servir de fond d'écran." };
  if (fs.statSync(f).size > (video ? 500 : 60) << 20) return { erreur: `Ce fichier est trop lourd (${video ? 500 : 60} Mo au maximum).` };
  fs.mkdirSync(FONDS, { recursive: true });
  const copie = path.join(FONDS, `${Date.now().toString(36)}.${ext}`);
  await fs.promises.copyFile(f, copie);
  return { type: video ? 'video' : 'image', url: pathToFileURL(copie).href };
}
// Au démarrage, efface les copies qu'aucun profil n'utilise plus.
function rangerFonds() {
  let noms, utilises;
  try { noms = fs.readdirSync(FONDS); utilises = fs.readFileSync(PROFILS, 'utf8'); JSON.parse(utilises); } catch { return; }
  for (const n of noms) if (/^[a-z0-9]+\.[a-z0-9]+$/.test(n) && !utilises.includes(n)) fs.rmSync(path.join(FONDS, n), { force: true });
}
async function choisirFichierImage(titre, chemin) {
  const r = chemin ? { filePaths: [chemin] } : await dialog.showOpenDialog(win, { title: titre, properties: ['openFile'], filters: [{ name: 'Images', extensions: Object.keys(TYPES) }] });
  const f = !r.canceled && r.filePaths[0];
  if (!f || !typeImage(f)) return null;
  if (fs.statSync(f).size > 30 << 20) return { erreur: 'Cette image est trop lourde (30 Mo au maximum).' };
  return { f };
}
const enDonnees = f => ({ donnees: `data:${typeImage(f)};base64,${fs.readFileSync(f).toString('base64')}` });
// Seules les images déjà montrées par Borne peuvent être relues : captures et images des jeux.
function fichierMontre(url) {
  if (![...captures().map(c => c.url), ...jeux.flatMap(j => [j.image, j.fond])].includes(url)) return null;
  return fileURLToPath(url.split('?')[0]);
}
async function imageJeu(id, source, chemin) {
  const j = jeux.find(x => x.id === id);
  if (!j) return null;
  if (source === 'origine') {
    const i = images[id];
    if (i?.fichier) fs.rmSync(path.join(IMAGES, i.fichier), { force: true });
    delete images[id];
    ecrire(ASSOCIEES, images);
    return vueImage(habiller(j));
  }
  const r = source === 'fichier' ? await choisirFichierImage(`Image de ${j.titre}`, chemin) : { f: fichierMontre(source) };
  if (!r?.f) return r?.erreur ? r : null;
  return associer(j, fs.readFileSync(r.f), path.extname(r.f).slice(1).toLowerCase(), true);
}

function dossiersRetroArch(p) {
  return [['savefile', 'saves'], ['savestate', 'states']].map(([cle, nom]) => {
    const d = path.join(SAUVEGARDES, p.id, 'retroarch', nom);
    fs.mkdirSync(d, { recursive: true });
    return `${cle}_directory = "${d}"\n`;
  }).join('');
}
const racineSauvegardes = (moteur, utilisateur) => P.racineSauvegardes(moteur.id, moteur.exe, app.getPath('documents'), {
  utilisateur, autres: Object.values(config.utilisateursPS3 || {}), retroarch: autre(profil) ? path.join(SAUVEGARDES, profil.id, 'retroarch', 'saves') : null,
});
// Remet une copie en place, avec les sauvegardes du profil en cours le temps de l'opération.
async function remettre(id, copie) {
  if (enCours) return { erreur: 'Ferme le jeu en cours avant de revenir en arrière.' };
  await rangement;
  const jeu = jeux.find(j => j.id === id), moteur = jeu && moteurDe(jeu);
  if (!moteur?.exe) return { erreur: "L'émulateur de ce jeu est introuvable." };
  try {
    echange.rendre();
    if (autre(profil)) echange.prendre(moteur.id, moteur.exe, profil.id);
    copies.remettre(racineSauvegardes(moteur, config.utilisateursPS3?.[profil.id]), profil.id, id, copie);
    return { ok: true };
  } catch (e) {
    return { erreur: `La sauvegarde n'a pas pu être remise. Ferme ${moteur.nom} s'il est ouvert, puis réessaie. (${e.code || e.message})` };
  } finally { await rendreSauvegardes(); }
}
// Émulateurs installés, une fois chacun, avec l'état de leurs réglages de manette.
let emulateurOuvert = null;
const MANETTES = path.join(CACHE, 'manettes');
const installes = () => [...new Map(systemes.flatMap(s => s.prets).filter(p => p.id).map(p => [p.id, { id: p.id, nom: B.APPS[p.id].nom, exe: p.exe }])).values()];
function etatManettes() {
  return installes().map(m => {
    let etat = 'main';
    try { etat = manettes.etat(m.id, m.exe, app.getPath('documents')); } catch { /* réglages illisibles : à voir dans l'émulateur */ }
    return { id: m.id, nom: m.nom, etat, consoles: systemes.filter(s => s.prets.some(p => p.id === m.id)).map(s => s.nom), modifie: manettes.modifie(m.id, MANETTES), ouvert: emulateurOuvert?.id === m.id };
  });
}
function reglerManettes(id, action) {
  const m = installes().find(x => x.id === id);
  if (!m) return { erreur: "Cet émulateur n'est plus installé." };
  if (enCours) return { erreur: "Ferme d'abord le jeu en cours." };
  // Un émulateur ouvert réécrirait ses réglages en se fermant.
  if (emulateurOuvert) return { erreur: `Ferme d'abord ${emulateurOuvert.nom}.` };
  try { return (action === 'remettre' ? manettes.remettre : manettes.configurer)(id, m.exe, app.getPath('documents'), MANETTES); } catch (e) { return { erreur: `Les réglages de ${m.nom} n'ont pas pu être écrits. (${e.code || e.message})` }; }
}
// Ouvre l'émulateur sans jeu, pour ses propres réglages. Borne revient devant quand il se ferme.
function ouvrirEmulateur(id) {
  const m = installes().find(x => x.id === id);
  if (!m) return { erreur: "Cet émulateur n'est plus installé." };
  if (enCours) return { erreur: "Ferme d'abord le jeu en cours." };
  if (emulateurOuvert) return { erreur: `${emulateurOuvert.nom} est déjà ouvert.` };
  return new Promise(ok => {
    const enfant = spawn(m.exe, [], { cwd: path.dirname(m.exe), stdio: 'ignore' });
    emulateurOuvert = m;
    const fini = () => { if (emulateurOuvert !== m) return; emulateurOuvert = null; if (win && !win.isDestroyed()) { montrerBorne(); envoyer('emulateurFerme', id); } };
    enfant.once('spawn', () => ok({ ok: true }));
    enfant.once('error', e => { emulateurOuvert = null; ok({ erreur: `${m.nom} n'a pas pu s'ouvrir. (${e.code || e.message})` }); });
    enfant.once('exit', fini);
  });
}
async function lancer(id, manette = {}) {
  await rangement;
  if (enCours) return { erreur: 'Un jeu est déjà en cours.' };
  if (emulateurOuvert) return { erreur: `Ferme d'abord ${emulateurOuvert.nom}, encore ouvert pour ses réglages.` };
  const jeu = jeux.find(j => j.id === id);
  if (!jeu || !fs.existsSync(jeu.id)) return { erreur: 'Ce fichier est introuvable. Relance une analyse de la bibliothèque.' };
  const moteur = moteurDe(jeu);
  if (!moteur) return { moteurManquant: jeu.systeme };
  if (moteur.type === 'systeme') {
    const erreur = await shell.openPath(jeu.id);
    return erreur ? { erreur } : { externe: true };
  }
  fs.writeFileSync(path.join(RACINE, 'retroarch-borne.cfg'), RETROARCH_CFG + (manette.vibrations === false ? 'input_rumble_gain = "0"\n' : '') + (MAC && moteur.cle === 'core:noods' ? 'microphone_enable = "false"\n' : '') + (autre(profil) ? dossiersRetroArch(profil) : '') + image.retroarch(manette.image));
  let fichier = jeu.id;
  const double = path.join(CACHE, '3ds');
  if (jeu.systeme === '3ds') try { fichier = corriger(jeu.id, double) || jeu.id; } catch (e) { console.warn('Jeu 3DS :', e.message); }
  const [exe, args] = B.commande(moteur, fichier, path.join(RACINE, 'retroarch-borne.cfg'));
  if (moteur.id === 'rpcs3') {
    try {
      const profil = profilManette(exe, jeu.serie, manette);
      if (profil) args.unshift('--input-config', profil);
    } catch { /* RPCS3 garde alors son propre profil */ }
  }
  try {
    if (moteur.id === 'azahar' && !jeu.idTitre) jeu.idTitre = idTitre(jeu.id);
    args.unshift(...image.appliquer(moteur, jeu, manette.image, RACINE, app.getPath('documents'), performances().leger));
  } catch { /* le jeu démarre avec les réglages de l'émulateur */ }
  if (moteur.id === 'vita3k') try { args.unshift(...vita.reglages(exe, RACINE)); } catch { /* il démarre alors dans une fenêtre */ }
  // RetroArch enregistre dans Documents : la question de macOS arrive ici, devant Borne, et non par-dessus le jeu.
  if (MAC && moteur.type === 'core') await fs.promises.readdir(app.getPath('documents')).catch(() => {});
  let utilisateur = null, suivi = null;
  try {
    echange.rendre();
    if (autre(profil)) {
      if (moteur.id === 'rpcs3') {
        config.utilisateursPS3 ||= {};
        utilisateur = P.utilisateurPS3(exe, profil, config.utilisateursPS3);
        if (config.utilisateursPS3[profil.id] !== utilisateur) { config.utilisateursPS3[profil.id] = utilisateur; ecrire(CONFIG, config); }
        args.unshift('--user-id', utilisateur);
      }
      echange.prendre(moteur.id, exe, profil.id);
    }
  } catch (e) {
    return { erreur: `Les sauvegardes de ${moteur.nom} sont utilisées par un autre programme. Ferme ${moteur.nom} s'il est ouvert, puis réessaie. (${e.code || e.message})` };
  }
  try {
    const racine = racineSauvegardes(moteur, utilisateur);
    if (racine) suivi = copies.avant(moteur.id, racine, profil.id, jeu.id);
  } catch { /* copie impossible : le jeu reste jouable */ }
  let veilleuse = null;
  // Sans son fichier de réglages, PCSX2 demanderait confirmation et ne garderait rien.
  try { if (moteur.id !== 'pcsx2' || args.includes('-gamecfg')) veilleuse = reprises.preparer(moteur.id, exe, jeu.id, profil.id, args, manette.normal); } catch (e) { console.warn('Partie en veille :', e.message); }
  const journal = fs.openSync(path.join(RACINE, 'dernier-lancement.log'), 'w');
  fs.writeSync(journal, `${exe} ${args.map(a => JSON.stringify(a)).join(' ')}\n\n`);
  const debut = Date.now();
  const enfant = spawn(exe, args, { cwd: path.dirname(exe), stdio: ['ignore', journal, journal] });
  enCours = enfant;
  partie = { jeu, exe, utilisateur, suivi, veilleuse, profil, debut, pauses: 0, pauseDepuis: 0 };
  if (MAC) mettreDevant(enfant).catch(e => console.warn('Premier plan :', e.message));
  if (veilleuse?.pose) rechargerAzahar(enfant, veilleuse).catch(e => console.warn('Partie en veille :', e.message));
  let fini = false;
  const terminer = (erreur, plantage = false) => {
    if (fini) return;
    fini = true;
    enCours = null;
    const secondes = tempsJoue();
    enPause = false;
    partie = derniereImage = null;
    fs.closeSync(journal);
    if (fichier !== jeu.id) try { fs.rmSync(double, { recursive: true, force: true }); } catch { /* effacé au prochain lancement */ }
    let garde = false, note = null;
    if (veilleuse) {
      try { garde = reprises.finir(veilleuse, { secondes, plantage, veille: enfant.veille }); } catch (e) { console.warn('Partie en veille :', e.message); }
      if (enfant.veille && !garde) note = "L'émulateur s'est fermé sans garder la partie. Reprends depuis ta dernière sauvegarde dans le jeu.";
      else if (veilleuse.reprise && !veilleuse.chargee && !garde && secondes >= 10) note = "La partie en veille n'a pas pu être rechargée. Elle est toujours gardée : tu peux réessayer.";
    }
    if (suivi) try { copies.apres(suivi, secondes); } catch (e) { console.warn('Copie des sauvegardes :', e.message); }
    rendreSauvegardes();
    if (win && !win.isDestroyed()) { auDessus(false); montrerBorne(); }
    envoyer('fin', { id, secondes, erreur, note, veille: garde });
  };
  enfant.once('error', e => terminer(`${moteur.nom} n'a pas pu démarrer : ${e.message}`, true));
  enfant.once('exit', (code, signal) => {
    const duree = Date.now() - debut, tot = duree < 10000;
    // Fermé tout de suite sans se plaindre : le plus souvent, un fichier de jeu illisible ou une console mal réglée.
    if (!enfant.arretDemande && !enfant.veille && !code && !signal && duree < 4000) return terminer(`${moteur.nom} s'est refermé aussitôt, sans dire pourquoi. Le fichier du jeu est peut-être abîmé, ou il manque le BIOS de la console. Le détail est dans dernier-lancement.log, dans le dossier Borne.`, true);
    if (enfant.arretDemande || (!code && !signal)) return terminer(null);
    // Certains émulateurs rendent un code non nul en quittant normalement : on n'alerte qu'au démarrage ou sur un plantage.
    terminer(tot || signal ? `${moteur.nom} s'est arrêté ${tot ? 'aussitôt' : 'brutalement'} (${signal || `code ${code}`}). Le détail est dans dernier-lancement.log, dans le dossier Borne.` : null, true);
  });
  return { ok: true, moteur: moteur.nom, retroarch: moteur.type === 'core' };
}

const attendre = ms => new Promise(r => setTimeout(r, ms));

// Sur Mac, un jeu en plein écran a son propre bureau : Borne passe devant en devenant l'application active, pas en restant au-dessus.
const auDessus = v => { if (!MAC) win.setAlwaysOnTop(v, 'screen-saver'); };
function montrerBorne() {
  win.show();
  if (MAC) app.focus({ steal: true });
  win.focus();
}
// Ramène Borne à l'écran et attend la fin du glissement des bureaux : macOS ignore le jeu tant qu'il dure.
async function borneAffichee(enfant) {
  montrerBorne();
  for (let j = 0, avant = null, calme = 0; j < 25 && calme < 3; j++) {
    await attendre(200);
    if (enCours !== enfant || enPause) return false;
    const c = F.fenetreDevant() === process.pid ? F.cadre(process.pid) : null;
    calme = c && c === avant ? calme + 1 : 0;
    avant = c;
  }
  return true;
}
// Un émulateur lancé par Borne n'est pas mis devant par macOS. Son plein écran ouvre un autre bureau, parfois après coup :
// on attend que sa fenêtre existe, puis on vérifie qu'elle est vraiment à l'écran.
async function mettreDevant(enfant) {
  for (let i = 0, vue = 0, essai = -9, tours = 0; i < 120 && enCours === enfant && vue < 4 && tours < 8; i++) {
    await attendre(500);
    if (enCours !== enfant || enPause) { vue = 0; continue; }
    const ou = F.affichage(enfant.pid);
    if (ou === 'visible') { vue++; continue; }
    vue = 0;
    if (ou === 'absente' || i - essai < 5) continue;
    essai = i; tours++;
    // Seule l'application active peut céder sa place, et macOS ne change de bureau que si une autre passe devant entre-temps.
    if (F.fenetreDevant() !== process.pid && !(await borneAffichee(enfant))) continue;
    F.premierPlan(enfant.pid);
  }
}

// Temps de jeu réel, pauses déduites.
function tempsJoue() {
  if (!partie) return 0;
  const enPauseDepuis = partie.pauseDepuis ? Date.now() - partie.pauseDepuis : 0;
  return Math.max(0, Math.round((Date.now() - partie.debut - partie.pauses - enPauseDepuis) / 1000));
}

// Dernière image du jeu : affichée derrière le menu pause, et enregistrée si la personne le demande.
async function photographier() {
  // Sans autorisation, macOS ne donnerait que le fond du bureau.
  if (MAC && systemPreferences.getMediaAccessStatus('screen') !== 'granted') return null;
  const ecran = screen.getDisplayMatching(win.getBounds());
  const thumbnailSize = { width: Math.round(ecran.size.width * ecran.scaleFactor), height: Math.round(ecran.size.height * ecran.scaleFactor) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
  const s = sources.find(x => x.display_id === String(ecran.id)) || sources[0];
  return s && !s.thumbnail.isEmpty() ? s.thumbnail : null;
}

function lireTrophees() {
  if (partie.jeu.systeme !== 'ps3') return null;
  try { return trophees(partie.exe, idTrophees(partie.jeu.id), u => partie.utilisateur ? u === partie.utilisateur : !Object.values(config.utilisateursPS3 || {}).includes(u)); } catch { return null; }
}

function captures() {
  let noms;
  const ici = capturesDe(profil);
  try { noms = fs.readdirSync(ici).filter(n => n.endsWith('.png')); } catch { return []; }
  return noms.map(nom => ({ nom: nom.slice(0, -4), date: fs.statSync(path.join(ici, nom)).mtimeMs, url: pathToFileURL(path.join(ici, nom)).href }))
    .sort((a, b) => b.date - a.date).slice(0, 60);
}
function enregistrerCapture() {
  if (!derniereImage || !partie) return null;
  const ici = capturesDe(partie.profil);
  fs.mkdirSync(ici, { recursive: true });
  const d = new Date(), n = x => String(x).padStart(2, '0');
  const titre = partie.jeu.titre.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').trim().slice(0, 80);
  fs.writeFileSync(path.join(ici, `${titre} ${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}.${n(d.getMinutes())}.${n(d.getSeconds())}.png`), derniereImage.toPNG());
  return captures();
}

async function pause() {
  if (!enCours || enPause) return null;
  const jeuEnCours = enCours;
  enPause = true;
  derniereImage = await Promise.race([photographier().catch(() => null), attendre(900).then(() => null)]);
  if (enCours !== jeuEnCours) return null;
  auDessus(true);
  if (win.isMinimized()) win.restore();
  win.show();
  win.moveTop();
  if (process.platform === 'win32') F.premierPlan(win.getNativeWindowHandle().readBigInt64LE());
  montrerBorne();
  // Le jeu a le temps de voir qu'il n'est plus au premier plan avant d'être gelé.
  await attendre(MAC ? 400 : 150); // sur Mac, le changement de bureau est animé
  if (enCours !== jeuEnCours || !enPause) return null;
  const gele = F.geler(jeuEnCours.pid);
  if (gele) partie.pauseDepuis = Date.now();
  const image = derniereImage && `data:image/jpeg;base64,${derniereImage.resize({ width: 1280 }).toJPEG(75).toString('base64')}`;
  return { image, gele, secondes: tempsJoue(), trophees: lireTrophees() };
}

// Bouton PS hors d'une partie : Borne passe devant la fenêtre en cours, qui continue de tourner.
let dAvant = null;
function devant() {
  if (!win.isFocused()) dAvant = { hwnd: F.fenetreDevant(), reduite: win.isMinimized() };
  if (win.isMinimized()) win.restore();
  auDessus(true);
  win.show();
  win.moveTop();
  if (process.platform === 'win32') F.premierPlan(win.getNativeWindowHandle().readBigInt64LE());
  montrerBorne();
  if (!enPause) auDessus(false);
}
// Rend la main à la fenêtre qui était devant.
function derriere() {
  const a = dAvant;
  dAvant = null;
  if (!a || enCours) return;
  if (a.reduite) win.minimize();
  F.premierPlan(a.hwnd);
  if (process.platform === 'linux' && !a.reduite) win.blur();
}

function reprendre() {
  if (!enCours) return;
  if (enPause) F.degeler(enCours.pid);
  enPause = false;
  if (partie.pauseDepuis) { partie.pauses += Date.now() - partie.pauseDepuis; partie.pauseDepuis = 0; }
  auDessus(false);
  F.ramenerJeu(enCours.pid);
  if (process.platform === 'linux') win.blur();
}

// Ferme le jeu avant de partir, pour ne pas le laisser tourner sans Borne.
async function quitter() {
  arreter();
  for (let i = 0; enCours && i < (MAC ? 80 : 30); i++) await attendre(100);
  await rangement;
  app.quit();
}
async function eteindre() {
  if (process.platform !== 'win32' && !MAC) return;
  arreter();
  for (let i = 0; enCours && i < (MAC ? 80 : 30); i++) await attendre(100);
  await rangement;
  if (MAC) { F.eteindreMac(); return; }
  spawn('shutdown.exe', ['/s', '/t', '0'], { detached: true, stdio: 'ignore' }).unref();
}

function arreter() {
  if (!enCours) return;
  // Un émulateur Mac peut répondre à cette demande par une question, ou l'ignorer : il n'a que quelques secondes.
  const enfant = enCours;
  if (MAC) setTimeout(() => { if (enCours === enfant) enfant.kill('SIGKILL'); }, 6000);
  enCours.arretDemande = true;
  if (enPause) F.degeler(enCours.pid);
  // Sur un arrêt poli, PCSX2 garderait la partie comme une mise en veille.
  enCours.kill(MAC && partie?.exe && /pcsx2/i.test(path.basename(partie.exe)) ? 'SIGKILL' : 'SIGTERM');
}

// Met la partie en veille : l'émulateur écrit son état, puis se ferme. En cas d'échec, le jeu reste ouvert et le menu revient.
let veilleEnCours = false;
async function veille() {
  const enfant = enCours, s = partie?.veilleuse;
  if (!enfant || !s || veilleEnCours) return { erreur: "Ce jeu ne peut pas être mis en veille." };
  veilleEnCours = true;
  try {
    reprises.demander(s);
    reprendre();
    await attendre(500);
    enfant.veille = true;
    const demande = s.moteur === 'pcsx2' ? F.demanderFermeture(enfant.pid) : await F.touches(enfant.pid, { rpcs3: [0x11, 0x53], azahar: [0x11, 0x10, 0x78], ppsspp: [0x71] }[s.moteur]);
    for (let i = 0, avant = null; demande && i < 80 && enCours === enfant; i++) {
      await attendre(250);
      if (s.moteur === 'pcsx2') continue; // il se ferme de lui-même
      const f = reprises.nouveau(s), t = f && f + R.trace(f);
      if (t && t === avant) { enfant.arretDemande = true; enfant.kill(); await attendre(1500); break; }
      avant = t;
    }
    if (enCours !== enfant || enfant.arretDemande) return { ok: true };
    enfant.veille = false;
    reprises.annuler(s);
    return { erreur: "L'émulateur n'a pas pu garder la partie. Le jeu est toujours ouvert : sauvegarde dans le jeu, puis ferme-le.", pause: await pause() };
  } finally { veilleEnCours = false; }
}
// Azahar n'a pas d'option de lancement pour cela : une fois le jeu affiché, on lui envoie son raccourci de chargement.
async function rechargerAzahar(enfant, s) {
  const journal = path.join(path.dirname(s.dossier), 'log', 'azahar_log.txt');
  const chargee = () => { try { return fs.readFileSync(journal, 'utf8').includes('Begin load of slot 0'); } catch { return false; } };
  let essais = 0;
  for (let i = 0; i < 120 && enCours === enfant && essais < 3; i++) {
    await attendre(500);
    if (enPause || !F.titre(enfant.pid).includes(' | ')) continue;
    await attendre(2000);
    if (enPause || enCours !== enfant) continue;
    essais++;
    if (!await F.touches(enfant.pid, [0x11, 0x10, 0x79])) continue;
    await attendre(1500);
    if (chargee()) { s.chargee = true; await attendre(3000); if (enCours === enfant && s.pose) reprises.retirer(s); return; }
  }
}

function poignees() {
  const sur = (canal, f) => ipcMain.handle(canal, (ev, ...a) => {
    if (ev.senderFrame?.url.split(/[?#]/)[0] !== pathToFileURL(PAGE).href) throw new Error('Origine refusée');
    return f(...a);
  });
  // Mises à jour : l'annonce est lue sur GitHub, puis Borne redémarre sur la nouvelle version.
  const MAJ = path.join(RACINE, 'maj'), SOURCE_MAJ = process.env.BORNE_MAJ;
  let annonce = null;
  sur('maj', async () => { try { annonce = await maj.verifier(net.fetch, SOURCE_MAJ); return { ...annonce, actuelle: maj.VERSION }; } catch (e) { return { actuelle: maj.VERSION, erreur: e.message }; } });
  sur('installerMaj', async () => {
    if (enCours) return { erreur: 'Ferme le jeu en cours avant de mettre Borne à jour.' };
    if (!annonce?.nouvelle || annonce.complete) return { erreur: "Cette mise à jour ne peut pas s'installer toute seule." };
    try { await maj.installer(annonce, MAJ, net.fetch, SOURCE_MAJ); } catch (e) { return { erreur: `La mise à jour n'a pas pu être installée. (${e.message})` }; }
    if (enCours) return { erreur: 'La mise à jour sera là au prochain démarrage de Borne.' };
    await rangement;
    app.relaunch(); app.quit();
    return { ok: true };
  });
  sur('etat', () => { try { maj.reussie(MAJ); } catch { /* sans effet sur Borne */ } const profils = lire(PROFILS, null); suivreProfils(profils); return { ...analyser(), profils, principal: config.principal, version: maj.VERSION }; });
  sur('analyser', analyser);
  sur('profils', p => {
    if (!p || !Array.isArray(p.liste)) throw new Error('Profils invalides');
    ecrire(PROFILS, p);
    suivreProfils(p);
  });
  sur('lancer', lancer);
  sur('arreter', arreter);
  sur('veille', veille);
  sur('reprises', () => reprises.liste(profil.id));
  // Émulateur d'un jeu précis ; sans choix, Borne décide.
  sur('moteurJeu', (id, cle) => {
    const jeu = jeux.find(j => j.id === id), s = jeu && systemes.find(x => x.id === jeu.systeme);
    if (!s || (cle && !s.prets.some(p => p.cle === cle))) return null;
    config.moteurParJeu ||= {};
    if (cle) config.moteurParJeu[id] = cle; else delete config.moteurParJeu[id];
    ecrire(CONFIG, config);
    choisirMoteurs();
    return { jeux };
  });
  sur('versions', async () => {
    const l = systemes.flatMap(s => (s.pret?.type === 'app' && versions.SOURCES[s.pret.id] ? [s.pret] : []));
    return versions.verifier(Object.fromEntries(await Promise.all(l.map(async m => [m.id, versions.dansJournal(m.id, m.exe) || await F.version(m.exe)]))), CACHE, net.fetch);
  });
  sur('batterieXbox', () => F.batterieXbox());
  sur('pause', pause);
  sur('reprendre', reprendre);
  sur('chercherJaquettes', chercherJaquettes);
  sur('imageJeu', imageJeu);
  sur('fondJeu', fondJeu);
  sur('choisirPhoto', async chemin => { const r = await choisirFichierImage('Choisir une image', chemin); return r?.f ? enDonnees(r.f) : r; });
  sur('choisirFond', choisirFond);
  sur('lirePhoto', url => { const f = fichierMontre(url); return f ? enDonnees(f) : null; });
  sur('devant', devant);
  sur('derriere', derriere);
  sur('ouvrirJeux', systeme => {
    const s = B.SYSTEMES.find(x => x.id === systeme);
    return shell.openPath(s ? path.join(JEUX, s.id) : JEUX);
  });
  sur('ouvrirMoteurs', () => { fs.mkdirSync(MOTEURS, { recursive: true }); return shell.openPath(MOTEURS); });
  sur('montrer', id => { if (jeux.some(j => j.id === id)) shell.showItemInFolder(id); });
  // Les jeux restent où ils sont : on retient seulement leur emplacement.
  sur('ajouterJeux', async (systeme, mode, chemin) => {
    const s = B.SYSTEMES.find(x => x.id === systeme);
    if (!s) return null;
    const r = chemin ? { filePaths: [chemin] } : await dialog.showOpenDialog(win, mode === 'dossier'
      ? { title: `Dossier de jeux ${s.nom}`, properties: ['openDirectory'] }
      : { title: `Jeux ${s.nom}`, properties: ['openFile', 'multiSelections'], filters: [{ name: `Jeux ${s.nom}`, extensions: [...s.ext, ...(s.paquets || [])] }] });
    if (r.canceled) return null;
    for (const chemin of r.filePaths) if (!config.sources.some(x => x.chemin === chemin)) config.sources.push({ chemin, systeme: s.id });
    ecrire(CONFIG, config);
    const avant = new Set(jeux.map(j => j.id));
    const etat = analyser();
    return { ...etat, ajoutes: etat.jeux.filter(j => !avant.has(j.id)).length };
  });
  sur('retirerSource', chemin => {
    config.sources = config.sources.filter(s => s.chemin !== chemin);
    ecrire(CONFIG, config);
    return analyser();
  });
  sur('ouvrirSite', id => { if (Object.hasOwn(B.APPS, id)) return shell.openExternal(B.APPS[id].site); });
  sur('choisirMoteur', async (id, chemin) => {
    if (!Object.hasOwn(B.APPS, id)) return null;
    const filters = process.platform === 'win32' ? [{ name: 'Programme', extensions: ['exe'] }] : MAC ? [{ name: 'Application', extensions: ['app'] }] : [];
    const r = chemin ? { filePaths: [chemin] } : await dialog.showOpenDialog(win, { title: `Où se trouve ${B.APPS[id].nom} ?`, properties: ['openFile'], filters, ...(MAC && { defaultPath: '/Applications' }) });
    if (r.canceled) return null;
    config.moteurs[id] = (/\.app$/i.test(r.filePaths[0]) && B.programmeDe(r.filePaths[0], B.APPS[id].unix)) || r.filePaths[0];
    ecrire(CONFIG, config);
    return { ...await analyser(), sansCoeur: id === 'retroarch' && B.sansCoeur(config.moteurs[id]) };
  });
  sur('performances', v => { config.performances = ['petit', 'normal'].includes(v) ? v : 'auto'; ecrire(CONFIG, config); return performances(); });
  sur('pleinEcran', v => { config.pleinEcran = !!v; ecrire(CONFIG, config); pleinEcran(!!v); });
  sur('effacerNavigation', async () => {
    const s = session.fromPartition(partitionDe(profil));
    await s.clearStorageData();
    await s.clearCache();
  });
  sur('quitter', quitter);
  sur('eteindre', eteindre);
  sur('copies', id => copies.liste(profil.id, id).map(({ id: n, genre, secondes }) => ({ id: n, genre, secondes })));
  sur('remettre', remettre);
  sur('explorer', (dossier, genre, systeme) => explorer(dossier, {
    jeux: [B.SYSTEMES.find(s => s.id === systeme)].flatMap(s => (s ? [...s.ext, ...(s.paquets || [])] : [])), programme: process.platform === 'win32' ? ['exe'] : MAC ? ['app'] : [''], image: Object.keys(TYPES), fond: [...Object.keys(TYPES), ...VIDEOS],
  }[genre] || [], [...(MAC ? [['Applications', '/Applications']] : []), ['Téléchargements', 'downloads'], ['Documents', 'documents'], ['Images', 'pictures'], ['Vidéos', 'videos'], ['Bureau', 'desktop']].map(([nom, d]) => ({ nom, chemin: d.startsWith('/') ? d : app.getPath(d) })).filter(d => fs.existsSync(d.chemin))));
  // Ouvrir Borne avec Windows. Sans argument : dit seulement si c'est activé.
  sur('demarrage', v => {
    if (MAC) return ouvertureMac(v);
    if (process.platform !== 'win32') return null;
    if (typeof v === 'boolean') app.setLoginItemSettings({ openAtLogin: v, path: process.execPath });
    return app.getLoginItemSettings({ path: process.execPath }).openAtLogin;
  });
  sur('volume', async v => await volume(v) || (['plus', 'moins', 'muet'].includes(v) ? F.volume(v) : null));
  sur('captures', captures);
  sur('enregistrerCapture', enregistrerCapture);
  sur('etatManettes', etatManettes);
  sur('reglerManettes', reglerManettes);
  sur('ouvrirEmulateur', ouvrirEmulateur);
  sur('bluetooth', async () => {
    if (!MAC && process.platform !== 'win32') return { erreur: true };
    try { await shell.openExternal(MAC ? 'x-apple.systempreferences:com.apple.BluetoothSettings' : 'ms-settings:bluetooth'); return {}; } catch { return { erreur: true }; }
  });
  sur('ouvrirCaptures', () => { const d = capturesDe(profil); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); });
  // Hors du menu pause, Borne n'a plus besoin de rester au-dessus de tout (Explorateur, fenêtres de choix).
  sur('auDessus', v => auDessus(!!v && enPause));
  // Mac : la première demande affiche la question de macOS, ensuite il faut passer par les Réglages.
  sur('autoriserCaptures', async demander => {
    if (!MAC) return null;
    if (demander && systemPreferences.getMediaAccessStatus('screen') !== 'granted') {
      await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }).catch(() => []);
      await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
    }
    return systemPreferences.getMediaAccessStatus('screen') === 'granted';
  });
}

// Ouverture avec la session : un agent de lancement, qui marche aussi pour une application non signée.
const AGENT = path.join(os.homedir(), 'Library', 'LaunchAgents', 'fr.borne.console.plist');
function ouvertureMac(v) {
  const paquet = process.execPath.split('.app/Contents/')[0] + '.app';
  if (v === false) fs.rmSync(AGENT, { force: true });
  if (v === true && app.isPackaged) {
    fs.mkdirSync(path.dirname(AGENT), { recursive: true });
    const x = paquet.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    fs.writeFileSync(AGENT, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>fr.borne.console</string><key>ProgramArguments</key><array><string>/usr/bin/open</string><string>${x}</string></array><key>RunAtLoad</key><true/></dict></plist>
`);
  }
  return fs.existsSync(AGENT);
}
// Sans menu, un Mac n'aurait ni copier-coller ni Commande-Q.
const menuMac = () => Menu.buildFromTemplate([
  { label: 'Borne', submenu: [{ role: 'hide', label: 'Masquer Borne' }, { role: 'hideOthers', label: 'Masquer les autres' }, { type: 'separator' }, { label: 'Quitter Borne', accelerator: 'Command+Q', click: () => quitter() }] },
  { label: 'Édition', submenu: [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' }, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }] },
  { label: 'Fenêtre', submenu: [{ role: 'minimize', label: 'Réduire' }, { label: 'Plein écran', accelerator: 'Control+Command+F', click: () => envoyer('pleinEcran') }] },
]);

// Sur Mac, Borne n'ouvre pas de bureau à part : macOS perdrait le jeu en glissant de l'un à l'autre.
const pleinEcran = v => (MAC ? win.setSimpleFullScreen(v) : win.setFullScreen(v));
function creerFenetre() {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 720, minHeight: 480, backgroundColor: '#0a0d14', title: 'Borne',
    icon: path.join(__dirname, '..', 'ui', 'icone.png'), fullscreen: !MAC && config.pleinEcran && !process.argv.includes('--fenetre'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), webviewTag: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  if (MAC && config.pleinEcran && !process.argv.includes('--fenetre')) pleinEcran(true);
  win.loadFile(PAGE);
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('focus', () => envoyer('focus', true));
  win.on('blur', () => envoyer('focus', false));
}

const estWeb = u => /^https?:\/\//i.test(u);
app.on('web-contents-created', (_, wc) => {
  wc.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload;
    prefs.nodeIntegration = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    if (!estWeb(params.src) || params.partition !== partitionDe(profil)) return e.preventDefault();
    session.fromPartition(params.partition).setPermissionRequestHandler((_, permission, repondre) => repondre(permission === 'fullscreen'));
  });
  if (wc.getType() !== 'webview') return;
  // Les nouvelles fenêtres s'ouvrent dans le même navigateur ; seul le web y est autorisé.
  wc.setWindowOpenHandler(({ url }) => { if (estWeb(url)) wc.loadURL(url).catch(() => {}); return { action: 'deny' }; });
  wc.on('will-navigate', e => { if (!estWeb(e.url)) e.preventDefault(); });
  wc.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && (i.key === 'F10' || (i.control && i.key.toLowerCase() === 'l'))) { e.preventDefault(); envoyer('navigateur', i.key === 'F10' ? 'fermer' : 'adresse'); }
  });
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(MAC ? menuMac() : null);
    preparer();
    rangerFonds();
    rendreSauvegardes();
    // Lumière des manettes : seule la page de Borne peut leur écrire, et seulement à celles de Sony.
    session.defaultSession.setDevicePermissionHandler(d => d.deviceType === 'hid' && d.device.vendorId === 0x054c && d.origin.startsWith('file:'));
    poignees();
    creerFenetre();
  });
  if (MAC) app.on('activate', () => { if (win && !win.isDestroyed() && !win.isVisible()) win.show(); });
  // Ne jamais laisser un jeu gelé derrière soi.
  app.on('before-quit', () => {
    if (enCours && enPause) F.degeler(enCours.pid);
    // Dans ce mode, macOS refuse de fermer la fenêtre, et Borne resterait ouverte.
    if (MAC && win && !win.isDestroyed() && win.isSimpleFullScreen()) pleinEcran(false);
  });
  app.on('window-all-closed', () => app.quit());
}
