// Parcourir les dossiers du PC à la manette, sans la fenêtre de Windows.
const fs = require('node:fs');
const path = require('node:path');

// Clés USB et disques externes d'un Mac.
function volumes() {
  if (process.platform !== 'darwin') return [];
  try { return fs.readdirSync('/Volumes', { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => ({ nom: e.name, chemin: path.join('/Volumes', e.name) })); } catch { return []; }
}
function explorer(dossier, extensions, raccourcis) {
  if (!dossier) {
    const lecteurs = process.platform === 'win32' ? [...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => `${l}:\\`).filter(d => fs.existsSync(d)).map(d => ({ nom: `Disque ${d.slice(0, 2)}`, chemin: d })) : [{ nom: 'Disque', chemin: '/' }, ...volumes()];
    return { chemin: null, parent: null, dossiers: [...raccourcis, ...lecteurs], fichiers: [] };
  }
  const ici = path.resolve(dossier), haut = path.dirname(ici);
  let l;
  try { l = fs.readdirSync(ici, { withFileTypes: true }); } catch { return { chemin: ici, parent: haut === ici ? null : haut, dossiers: [], fichiers: [], erreur: true }; }
  const ordre = (a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true });
  const vers = e => ({ nom: e.name, chemin: path.join(ici, e.name) });
  l = l.filter(e => !/^[.$]/.test(e.name) && e.name !== 'System Volume Information');
  const genre = e => { if (!e.isSymbolicLink()) return e.isDirectory(); try { return fs.statSync(path.join(ici, e.name)).isDirectory(); } catch { return null; } };
  // Sur Mac, une application est un dossier « .app » : elle se choisit comme un fichier.
  const voulue = e => extensions.includes(path.extname(e.name).slice(1).toLowerCase()), app = e => /\.app$/i.test(e.name) && process.platform === 'darwin';
  return {
    chemin: ici, parent: haut === ici ? null : haut,
    dossiers: l.filter(e => genre(e) === true && !app(e)).map(vers).sort(ordre),
    fichiers: l.filter(e => (genre(e) === false || app(e)) && voulue(e)).map(vers).sort(ordre),
  };
}
module.exports = { explorer };
