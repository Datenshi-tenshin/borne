// Jeux PS Vita : Vita3K les installe dans sa propre mémoire. Borne liste ce qui s'y trouve et les lance en plein écran.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { lireSfo } = require('./ps3');
const donnees = require('./donnees');

const lire = (f, enc) => { try { return fs.readFileSync(f, enc); } catch { return null; } };
const valeur = (texte, cle) => texte?.match(new RegExp(`^${cle}:[ \\t]*(.*?)[ \\t]*\\r?$`, 'm'))?.[1].replace(/^"(.*)"$/, (_, v) => v.replace(/\\\\/g, '\\')).replace(/^'(.*)'$/, '$1') || null;

// Réglages et mémoire de Vita3K : un dossier « portable » à côté du programme l'emporte.
function lieux(exe) {
  const ici = path.dirname(exe), portable = path.join(donnees.mac() ? donnees.autour(exe) : ici, 'portable');
  if (fs.existsSync(portable)) return { config: path.join(portable, 'config.yml'), memoire: path.join(portable, 'fs') };
  if (donnees.mac()) {
    const base = donnees.bibliotheque('Vita3K', 'Vita3K'), config = path.join(base, 'config.yml');
    return { config, memoire: valeur(lire(config, 'utf8'), 'pref-path') || (fs.existsSync(path.join(base, 'ux0')) ? base : path.join(base, 'fs')) };
  }
  const config = path.join(ici, 'config.yml');
  return { config, memoire: valeur(lire(config, 'utf8'), 'pref-path') || path.join(process.env.APPDATA || ici, 'Vita3K', 'Vita3K') };
}
const joueur = exe => { const { config, memoire } = lieux(exe), u = valeur(lire(config, 'utf8'), 'user-id'); return path.join(memoire, 'ux0', 'user', /^\d\d$/.test(u) ? u : '00'); };

function jeux(exe) {
  const apps = path.join(lieux(exe).memoire, 'ux0', 'app');
  let l = [];
  try { l = fs.readdirSync(apps); } catch { /* rien d'installé */ }
  return l.flatMap(serie => {
    const id = path.join(apps, serie), sys = path.join(id, 'sce_sys'), sfo = lireSfo(lire(path.join(sys, 'param.sfo')));
    if (!/^[A-Z0-9]{9}$/.test(serie) || !sfo || !/^gd/.test(sfo.CATEGORY || 'gd')) return [];
    const image = nom => { const f = path.join(sys, nom); return fs.existsSync(f) ? pathToFileURL(f).href : null; };
    return [{ id, titre: (sfo.TITLE || sfo.STITLE || serie).replace(/\s+/g, ' ').trim(), systeme: 'psvita', serie, image: null, icone: image('icon0.png'), fond: image('pic0.png') }];
  });
}
// Le plein écran n'existe que dans les réglages : Vita3K reçoit une copie des siens, qu'il ne modifie pas.
function reglages(exe, sortie) {
  const texte = lire(lieux(exe).config, 'utf8');
  if (texte === null) return [];
  const f = path.join(sortie, 'vita3k-borne.yml'), ligne = 'boot-apps-full-screen: true', motif = /^boot-apps-full-screen:.*$/m;
  fs.writeFileSync(f, motif.test(texte) ? texte.replace(motif, ligne) : `${texte.trimEnd()}\n${ligne}\n`);
  return ['-c', f, '-w'];
}
module.exports = { jeux, joueur, lieux, reglages };
