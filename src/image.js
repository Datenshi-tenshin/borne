// Applique les réglages d'image d'un jeu au lancement, sans toucher aux réglages généraux des émulateurs.
const fs = require('node:fs');
const path = require('node:path');
const { valides } = require('../ui/reglagesjeu');
const donnees = require('./donnees');
const ppsspp = require('./ppsspp');

const lire = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

// Remplace ou ajoute des clés dans une partie d'un fichier : « [Partie] cle=valeur » ou YAML « Partie:\n  cle: valeur ».
function modifier(texte, partie, valeurs, yaml) {
  const nl = texte.includes('\r\n') ? '\r\n' : '\n', lignes = texte ? texte.split(/\r?\n/) : [];
  const titre = yaml ? `${partie}:` : `[${partie}]`, fin = yaml ? /^\S/ : /^\[/;
  let i = lignes.findIndex(l => l.trimEnd() === titre);
  if (i < 0) { while (lignes.length && !lignes.at(-1).trim()) lignes.pop(); i = lignes.push(titre) - 1; lignes.push(''); }
  let j = lignes.findIndex((l, k) => k > i && fin.test(l));
  if (j < 0) j = lignes.length;
  for (const [cle, v] of Object.entries(valeurs)) {
    const ligne = yaml ? `  ${cle}: ${v}` : `${cle}=${v}`;
    const k = lignes.findIndex((l, n) => n > i && n < j && (yaml ? l.startsWith(`  ${cle}:`) : l.split('=')[0].trim() === cle));
    if (k >= 0) lignes[k] = ligne; else { lignes.splice(i + 1, 0, ligne); j++; }
  }
  return lignes.join(nl);
}

// Ajoute à une configuration de RPCS3 les seules valeurs d'une autre, partielle, en gardant tout le reste.
function fusionner(texte, ajout) {
  const nl = texte.includes('\r\n') ? '\r\n' : '\n', lignes = texte.trimEnd().split(/\r?\n/), pile = [];
  const marge = l => l.search(/\S/), suite = (l, d) => l.trim() === '' || marge(l) > d || (marge(l) === d && l.trim().startsWith('- '));
  const fin = i => { let j = i + 1; while (j < lignes.length && suite(lignes[j], marge(lignes[i]))) j++; return j; };
  const lu = ajout.split(/\r?\n/).filter(l => l.trim());
  for (let n = 0; n < lu.length; n++) {
    const m = lu[n].match(/^( *)([^-\s:][^:]*):(.*)$/);
    if (!m) continue;
    const d = m[1].length;
    while (pile.length && pile.at(-1).d >= d) pile.pop();
    const cle = `${'  '.repeat(pile.length)}${m[2]}:`, debut = pile.length ? pile.at(-1).i + 1 : 0, borne = pile.length ? fin(pile.at(-1).i) : lignes.length;
    let i = lignes.findIndex((l, k) => k >= debut && k < borne && (l === cle || l.startsWith(`${cle} `)));
    // Une liste remplace l'ancienne en entier, comme dans RPCS3.
    const liste = [];
    while (!m[3].trim() && lu[n + 1]?.trim().startsWith('- ')) liste.push(`${'  '.repeat(pile.length + 1)}${lu[++n].trim()}`);
    if (m[3].trim() || liste.length) {
      const neuf = [m[3].trim() ? `${cle} ${m[3].trim()}` : cle, ...liste];
      if (i >= 0) lignes.splice(i, fin(i) - i, ...neuf); else lignes.splice(debut, 0, ...neuf);
      continue;
    }
    if (i < 0) { i = pile.length ? debut : lignes.length; lignes.splice(i, 0, cle); }
    pile.push({ d, i });
  }
  return lignes.join(nl) + nl;
}
// RPCS3 a une liste officielle de réglages par jeu, mais l'ignore dès qu'on lui donne un fichier : Borne les y recopie.
function officiels(dossiers, serie) {
  for (const d of dossiers) try {
    const c = JSON.parse(lire(path.join(d, 'GuiConfigs', 'config_database.dat'))).games[serie].config;
    if (typeof c === 'string') return c;
  } catch { /* pas de liste, ou jeu absent */ }
  return '';
}
function ps3(exe, serie, r, sortie, conseilles = [], leger = false) {
  const ici = donnees.rpcs3(exe), portable = path.join(ici, 'portable');
  const base = fs.existsSync(portable) ? portable : ici;
  const dossiers = [path.join(base, 'config'), base];
  for (const d of dossiers) {
    // Comme dans RPCS3 : un réglage du jeu fait par la personne passe avant la liste officielle.
    const sien = serie && lire(path.join(d, 'custom_configs', `config_${serie}.yml`)), general = sien || lire(path.join(d, 'config.yml'));
    if (!general) continue;
    const liste = sien || !serie ? '' : officiels(dossiers, serie), source = liste ? fusionner(general, liste) : general;
    // La liste coupe le filtrage dans les jeux dont il abîme l'image : un simple conseil de Borne ne le remet pas.
    if (conseilles.includes('filtrage') && /^ +Anisotropic Filter Override:/m.test(liste)) r = { ...r, filtrage: undefined };
    const v = {};
    if (r.resolution) v['Resolution Scale'] = r.resolution;
    if (r.filtrage) v['Anisotropic Filter Override'] = r.filtrage;
    if (r.format) v['Aspect ratio'] = r.format;
    if (r.fluidite) v['Frame limit'] = r.fluidite;
    // Un fil de plus pour l'image prend la place des autres sur un processeur à 4 cœurs : mesuré sur l'intro de GTA IV.
    // Un réglage du jeu fait par la personne reste tel quel, et sans rien à changer RPCS3 démarre sans fichier de Borne.
    if (leger && serie && !sien && /^  Multithreaded RSX: true\s*$/m.test(source)) v['Multithreaded RSX'] = 'false';
    if (!Object.keys(v).length) return [];
    const f = path.join(sortie, 'rpcs3-borne.yml');
    fs.writeFileSync(f, modifier(source, 'Video', v, true));
    return ['--config', f];
  }
  return [];
}
// Numéro du disque (SLES-12345), lu dans son fichier de démarrage. Introuvable dans une image compressée.
function seriePS2(jeu) {
  try {
    const h = fs.openSync(jeu, 'r');
    try {
      const b = Buffer.alloc(8 << 20), n = fs.readSync(h, b, 0, b.length, 0);
      const m = b.toString('latin1', 0, n).match(/cdrom0:\\+([A-Z]{4})[_-](\d{3})\.?(\d{2})/i);
      return m ? `${m[1].toUpperCase()}-${m[2]}${m[3]}` : null;
    } finally { fs.closeSync(h); }
  } catch { return null; }
}
// Ce fichier remplace celui que PCSX2 garde pour le jeu : on part donc de celui de la personne. Il active aussi la mise en veille.
// L'option « -gamecfg » manque aux versions stables de PCSX2, qui refusent alors de démarrer : on la cherche dans le programme.
const connues = new Map();
function accepteReglages(exe) {
  if (!donnees.mac()) return true;
  try {
    const s = fs.statSync(exe), cle = `${exe}|${s.size}|${s.mtimeMs}`;
    if (!connues.has(cle)) { const b = fs.readFileSync(exe); connues.set(cle, b.includes(Buffer.from('-gamecfg', 'utf16le')) || b.includes('-gamecfg')); }
    return connues.get(cle);
  } catch { return false; }
}
function ps2(exe, jeu, r, sortie, documents) {
  if (!accepteReglages(exe)) return [];
  const siens = path.join(donnees.pcsx2(exe, documents), 'gamesettings');
  let l = [];
  try { l = fs.readdirSync(siens).filter(f => /\.ini$/i.test(f)); } catch { /* aucun */ }
  const serie = l.length ? seriePS2(jeu.id) : null, f0 = serie && l.find(f => f.toUpperCase().startsWith(`${serie}_`));
  if (l.length && !serie && !Object.keys(r).length) return [];
  const v = {};
  if (r.resolution) v.upscale_multiplier = r.resolution;
  if (r.filtrage) v.MaxAnisotropy = r.filtrage;
  if (r.format) v.AspectRatio = r.format;
  if (r.fluidite) v.VsyncEnable = r.fluidite;
  const f = path.join(sortie, 'pcsx2-borne.ini');
  let texte = (f0 && lire(path.join(siens, f0))) || '';
  if (Object.keys(v).length) texte = modifier(texte, 'EmuCore/GS', v);
  texte = modifier(modifier(texte, 'EmuCore', { SaveStateOnShutdown: 'true' }), 'UI', { ConfirmShutdown: 'false' });
  fs.writeFileSync(f, texte);
  return ['-gamecfg', f];
}
// Azahar recopie les réglages du jeu dans ses réglages généraux : les siens sont notés avant la partie, puis remis.
const MEMO = 'azahar-avant.json';
// Raccourcis que Borne envoie à Azahar pour garder et recharger une partie, le temps de celle-ci.
const RAPIDE = 'Shortcuts\\Main%20Window\\Quick%20';
const VEILLE = { [`${RAPIDE}Save\\KeySeq`]: 'Ctrl+Shift+F9', [`${RAPIDE}Load\\KeySeq`]: 'Ctrl+Shift+F10', saveStateWarning: 'false' };
const valeur = (texte, cle) => texte.split(/\r?\n/).find(l => l.startsWith(`${cle}=`))?.slice(cle.length + 1);
function noter(f, v, sortie) {
  const texte = lire(f), cles = {};
  if (texte === null) return;
  for (const cle of ['resolution_factor', 'use_vsync', ...Object.keys(VEILLE)]) if (v[cle]) cles[cle] = { partie: cle in VEILLE ? 'UI' : 'Renderer', pose: v[cle], avant: valeur(texte, cle), defaut: valeur(texte, `${cle}\\default`) };
  if (Object.keys(cles).length) fs.writeFileSync(path.join(sortie, MEMO), JSON.stringify({ f, cles }));
}
function rendre(sortie) {
  ppsspp.rendre(sortie);
  const memo = path.join(sortie, MEMO), brut = lire(memo);
  if (brut === null) return;
  try {
    const { f, cles } = JSON.parse(brut), texte = lire(f), parties = {};
    for (const [cle, c] of Object.entries(cles)) {
      if (texte === null || valeur(texte, cle) !== c.pose || (c.avant === c.pose && c.defaut !== 'true')) continue;
      const v = parties[c.partie || 'Renderer'] ||= {};
      if (c.avant !== undefined) v[cle] = c.avant;
      v[`${cle}\\default`] = c.defaut ?? (c.avant === undefined ? 'true' : 'false');
    }
    const neuf = Object.entries(parties).reduce((t, [partie, v]) => modifier(t, partie, v), texte);
    if (neuf !== texte) fs.writeFileSync(f, neuf);
  } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  fs.rmSync(memo, { force: true });
}
// Azahar a déjà un fichier par jeu : seules nos deux clés y changent.
function n3ds(exe, titre, r, sortie) {
  const config = donnees.azaharConfig(exe);
  const general = path.join(config, 'qt-config.ini'), texte = lire(general);
  noter(general, { ...r.resolution && { resolution_factor: r.resolution }, ...r.fluidite && { use_vsync: r.fluidite }, ...VEILLE }, sortie);
  if (texte !== null) fs.writeFileSync(general, modifier(texte, 'UI', Object.fromEntries(Object.entries(VEILLE).flatMap(([c, x]) => [[c, x], [`${c}\\default`, 'false']]))));
  if (!titre) return;
  const f = path.join(config, 'custom', `${titre}.ini`);
  const avant = lire(f);
  if (avant === null && !Object.keys(r).length) return;
  const v = {};
  for (const [cle, x] of [['resolution_factor', r.resolution], ['use_vsync', r.fluidite]]) {
    if (x) { v[`${cle}\\use_global`] = 'false'; v[cle] = x; } else if (avant?.includes(`${cle}\\use_global=false`)) v[`${cle}\\use_global`] = 'true';
  }
  if (!Object.keys(v).length) return;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, modifier(avant || '', 'Renderer', v));
}
const retroarch = r => (r.format ? `aspect_ratio_index = "${r.format}"\n` : '') + (r.fluidite ? `video_vsync = "${r.fluidite}"\n` : '');

function appliquer(moteur, jeu, reglages, sortie, documents, leger) {
  rendre(sortie);
  const r = valides(moteur.id, reglages), vide = !Object.keys(r).length;
  if (moteur.id === 'azahar') { n3ds(moteur.exe, jeu.idTitre, r, sortie); return []; }
  if (moteur.id === 'ppsspp') { ppsspp.appliquer(moteur.exe, jeu.id, r, sortie, documents); return []; }
  if (moteur.id === 'pcsx2') return ps2(moteur.exe, jeu, r, sortie, documents);
  return moteur.id === 'rpcs3' && (!vide || leger) ? ps3(moteur.exe, jeu.serie, r, sortie, reglages?.conseilles, leger) : [];
}
module.exports = { accepteReglages, appliquer, rendre, modifier, fusionner, retroarch: r => retroarch(valides('retroarch', r)) };
