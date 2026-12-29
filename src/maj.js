// Mises à jour : lues sur la branche « maj » du dépôt GitHub, vérifiées, puis utilisées au démarrage suivant.
// L'application installée n'est jamais modifiée : revenir en arrière consiste à ne plus lire la mise à jour.
const path = require('node:path');
const crypto = require('node:crypto');
let fs;
try { fs = require('original-fs'); } catch { fs = require('node:fs'); } // Electron lit l'intérieur des .asar, il faut le fichier lui-même.

const SOURCE = 'https://raw.githubusercontent.com/Datenshi-tenshin/borne/maj/';
const VERSION = require('../package.json').version;
const FORME = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const comparer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const empreinte = octets => crypto.createHash('sha256').update(octets).digest('hex');
const lire = d => { try { return JSON.parse(fs.readFileSync(path.join(d, 'actuelle.json'), 'utf8')); } catch { return null; } };
const ecrire = (d, o) => { const f = path.join(d, 'actuelle.json'); fs.writeFileSync(`${f}.tmp`, JSON.stringify(o)); fs.renameSync(`${f}.tmp`, f); };
const fichier = v => `borne-${v}.asar`;

function choisir(dossier) {
  const m = lire(dossier);
  if (!m || !FORME.test(m.version) || m.refusee || comparer(m.version, VERSION) <= 0) return null;
  if (m.electron !== process.versions.electron) return null;
  const f = path.join(dossier, fichier(m.version));
  if (!fs.existsSync(f) || empreinte(fs.readFileSync(f)) !== m.sha256) return null;
  if ((m.essais || 0) >= 2) { refuser(dossier); return null; }
  ecrire(dossier, { ...m, essais: (m.essais || 0) + 1 });
  return f;
}
const refuser = dossier => { const m = lire(dossier); if (m) ecrire(dossier, { ...m, refusee: true }); };
// L'accueil s'est affiché : la version est bonne.
const reussie = dossier => { const m = lire(dossier); if (m?.essais && m.version === VERSION) ecrire(dossier, { ...m, essais: 0 }); };

async function verifier(fetch, source = SOURCE) {
  const r = await fetch(`${source}version.json?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Réponse ${r.status}`);
  const m = await r.json();
  if (!FORME.test(m.version) || !/^[0-9a-f]{64}$/.test(m.sha256)) throw new Error('Annonce illisible');
  return { version: m.version, sha256: m.sha256, electron: String(m.electron), notes: (Array.isArray(m.notes) ? m.notes : []).slice(0, 12).map(n => String(n).slice(0, 300)),
    nouvelle: comparer(m.version, VERSION) > 0, complete: m.electron !== process.versions.electron };
}
async function installer(m, dossier, fetch, source = SOURCE) {
  const r = await fetch(`${source}${fichier(m.version)}`, { cache: 'no-store', signal: AbortSignal.timeout(180000) });
  if (!r.ok) throw new Error(`Réponse ${r.status}`);
  const octets = Buffer.from(await r.arrayBuffer());
  if (empreinte(octets) !== m.sha256) throw new Error('Le fichier reçu est abîmé');
  fs.mkdirSync(dossier, { recursive: true });
  const f = path.join(dossier, fichier(m.version));
  fs.writeFileSync(`${f}.tmp`, octets); fs.renameSync(`${f}.tmp`, f);
  ecrire(dossier, { version: m.version, sha256: m.sha256, electron: m.electron, essais: 0 });
  // Les fichiers plus anciens ne servent plus, sauf celui en cours d'utilisation.
  for (const n of fs.readdirSync(dossier)) if (/^borne-.*\.asar$/.test(n) && ![fichier(m.version), fichier(VERSION)].includes(n)) try { fs.rmSync(path.join(dossier, n)); } catch { /* encore ouvert */ }
}
module.exports = { VERSION, choisir, refuser, reussie, verifier, installer, comparer };
