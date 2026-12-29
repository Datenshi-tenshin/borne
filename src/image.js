// Applique les réglages d'image d'un jeu au lancement, sans toucher aux réglages généraux des émulateurs.
const fs = require('node:fs');
const path = require('node:path');
const { valides } = require('../ui/reglagesjeu');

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

function ps3(exe, serie, r, sortie) {
  const ici = path.dirname(exe), portable = path.join(ici, 'portable');
  const base = fs.existsSync(portable) ? portable : ici;
  for (const d of [path.join(base, 'config'), base]) {
    const source = (serie && lire(path.join(d, 'custom_configs', `config_${serie}.yml`))) || lire(path.join(d, 'config.yml'));
    if (!source) continue;
    const v = {};
    if (r.resolution) v['Resolution Scale'] = r.resolution;
    if (r.format) v['Aspect ratio'] = r.format;
    if (r.fluidite) v['Frame limit'] = r.fluidite;
    const f = path.join(sortie, 'rpcs3-borne.yml');
    fs.writeFileSync(f, modifier(source, 'Video', v, true));
    return ['--config', f];
  }
  return [];
}
function ps2(r, sortie) {
  const v = {};
  if (r.resolution) v.upscale_multiplier = r.resolution;
  if (r.format) v.AspectRatio = r.format;
  if (r.fluidite) v.VsyncEnable = r.fluidite;
  const f = path.join(sortie, 'pcsx2-borne.ini');
  fs.writeFileSync(f, modifier('', 'EmuCore/GS', v));
  return ['-gamecfg', f];
}
// Azahar recopie les réglages du jeu dans ses réglages généraux : les siens sont notés avant la partie, puis remis.
const MEMO = 'azahar-avant.json';
const valeur = (texte, cle) => texte.split(/\r?\n/).find(l => l.startsWith(`${cle}=`))?.slice(cle.length + 1);
function noter(f, v, sortie) {
  const texte = lire(f), cles = {};
  if (texte === null) return;
  for (const cle of ['resolution_factor', 'use_vsync']) if (v[cle]) cles[cle] = { pose: v[cle], avant: valeur(texte, cle), defaut: valeur(texte, `${cle}\\default`) };
  if (Object.keys(cles).length) fs.writeFileSync(path.join(sortie, MEMO), JSON.stringify({ f, cles }));
}
function rendre(sortie) {
  const memo = path.join(sortie, MEMO), brut = lire(memo);
  if (brut === null) return;
  try {
    const { f, cles } = JSON.parse(brut), texte = lire(f), v = {};
    for (const [cle, c] of Object.entries(cles)) {
      if (texte === null || valeur(texte, cle) !== c.pose || c.avant === c.pose) continue;
      if (c.avant !== undefined) v[cle] = c.avant;
      v[`${cle}\\default`] = c.defaut ?? (c.avant === undefined ? 'true' : 'false');
    }
    if (Object.keys(v).length) fs.writeFileSync(f, modifier(texte, 'Renderer', v));
  } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  fs.rmSync(memo, { force: true });
}
// Azahar a déjà un fichier par jeu : seules nos deux clés y changent.
function n3ds(exe, titre, r, sortie) {
  if (!titre) return;
  const ici = path.dirname(exe);
  const f = path.join(fs.existsSync(path.join(ici, 'user')) ? path.join(ici, 'user') : path.join(process.env.APPDATA || ici, 'Azahar'), 'config', 'custom', `${titre}.ini`);
  const avant = lire(f);
  if (avant === null && !Object.keys(r).length) return;
  const v = {};
  for (const [cle, x] of [['resolution_factor', r.resolution], ['use_vsync', r.fluidite]]) {
    if (x) { v[`${cle}\\use_global`] = 'false'; v[cle] = x; } else if (avant?.includes(`${cle}\\use_global=false`)) v[`${cle}\\use_global`] = 'true';
  }
  if (!Object.keys(v).length) return;
  noter(path.join(path.dirname(f), '..', 'qt-config.ini'), v, sortie);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, modifier(avant || '', 'Renderer', v));
}
const retroarch = r => (r.format ? `aspect_ratio_index = "${r.format}"\n` : '') + (r.fluidite ? `video_vsync = "${r.fluidite}"\n` : '');

function appliquer(moteur, jeu, reglages, sortie) {
  rendre(sortie);
  const r = valides(moteur.id, reglages), vide = !Object.keys(r).length;
  if (moteur.id === 'azahar') { n3ds(moteur.exe, jeu.idTitre, r, sortie); return []; }
  if (vide) return [];
  return moteur.id === 'rpcs3' ? ps3(moteur.exe, jeu.serie, r, sortie) : moteur.id === 'pcsx2' ? ps2(r, sortie) : [];
}
module.exports = { appliquer, rendre, modifier, retroarch: r => retroarch(valides('retroarch', r)) };
