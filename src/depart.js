// Point d'entrée : démarre la version la plus récente, celle de l'application ou une mise à jour téléchargée.
// Une mise à jour qui n'arrive pas jusqu'à l'accueil deux fois de suite est ignorée.
const { app } = require('electron');
const path = require('node:path');
const maj = require('./maj');

const racine = process.env.BORNE_DOSSIER || path.join(app.getPath('documents'), 'Borne');
if (process.env.BORNE_DOSSIER) app.setPath('userData', path.join(racine, '.navigateur'));
// Borne déjà ouverte : celle-ci s'arrête là (main.js de la première passe devant), sans compter comme un essai.
let choix = null;
if (!app.requestSingleInstanceLock()) app.exit();
else try { choix = maj.choisir(path.join(racine, 'maj')); } catch (e) { console.warn('Mise à jour ignorée :', e.message); }
global.borneBase = path.join(__dirname, '..');
if (choix) {
  try { require(path.join(choix, 'src', 'main.js')); } catch (e) { console.error('Mise à jour ignorée :', e); maj.refuser(path.join(racine, 'maj')); app.relaunch(); app.exit(); }
} else require('./main.js');
