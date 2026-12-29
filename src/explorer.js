// Parcourir les dossiers du PC à la manette, sans la fenêtre de Windows.
const fs = require('node:fs');
const path = require('node:path');

function explorer(dossier, extensions, raccourcis) {
  if (!dossier) {
    const lecteurs = process.platform === 'win32' ? [...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => `${l}:\\`).filter(d => fs.existsSync(d)).map(d => ({ nom: `Disque ${d.slice(0, 2)}`, chemin: d })) : [{ nom: 'Disque', chemin: '/' }];
    return { chemin: null, parent: null, dossiers: [...raccourcis, ...lecteurs], fichiers: [] };
  }
  const ici = path.resolve(dossier), haut = path.dirname(ici);
  let l;
  try { l = fs.readdirSync(ici, { withFileTypes: true }); } catch { return { chemin: ici, parent: haut === ici ? null : haut, dossiers: [], fichiers: [], erreur: true }; }
  const ordre = (a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true });
  const vers = e => ({ nom: e.name, chemin: path.join(ici, e.name) });
  l = l.filter(e => !/^[.$]/.test(e.name) && e.name !== 'System Volume Information');
  const genre = e => { if (!e.isSymbolicLink()) return e.isDirectory(); try { return fs.statSync(path.join(ici, e.name)).isDirectory(); } catch { return null; } };
  return {
    chemin: ici, parent: haut === ici ? null : haut,
    dossiers: l.filter(e => genre(e) === true).map(vers).sort(ordre),
    fichiers: l.filter(e => genre(e) === false && extensions.includes(path.extname(e.name).slice(1).toLowerCase())).map(vers).sort(ordre),
  };
}
module.exports = { explorer };
