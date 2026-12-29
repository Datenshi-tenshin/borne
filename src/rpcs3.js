// Profil de manette « Borne » pour RPCS3 : une copie du profil actif, sans le bouton PS, pour que
// ce bouton ouvre l'écran de Borne et non le menu de RPCS3. Les réglages d'origine ne sont jamais modifiés.
const fs = require('node:fs');
const path = require('node:path');
const donnees = require('./donnees');
const { couleur } = require('../ui/lumiere');

// Toutes les manettes du profil gardent leur teinte ; seule l'intensité change.
function regler(profil, { luminosite, vibrations }) {
  if (vibrations === false) profil = profil.replace(/^(\s*(?:Large|Small) Vibration Motor Multiplier: )\d+/gm, (_, a) => `${a}0`);
  if (!Number.isInteger(luminosite)) return profil;
  return profil
    .replace(/^(\s*Color Value R: )(\d+)(\r?\n\s*Color Value G: )(\d+)(\r?\n\s*Color Value B: )(\d+)/gm, (_, a, r, b, v, c, bl) => {
      const [x, y, z] = couleur([+r, +v, +bl], luminosite);
      return a + x + b + y + c + z;
    })
    .replace(/^(\s*LED battery indicator brightness: )\d+/gm, `$1${luminosite}`);
}

function profilManette(exe, serie, reglages = {}) {
  const dossier = donnees.rpcs3(exe);
  const portable = path.join(dossier, 'portable');
  const base = [fs.existsSync(portable) ? portable : null, process.env.RPCS3_CONFIG_DIR, dossier].find(Boolean);
  for (const racine of [path.join(base, 'config', 'input_configs'), path.join(base, 'input_configs')]) {
    const lire = f => { try { return fs.readFileSync(path.join(racine, f), 'utf8'); } catch { return null; } };
    const actifs = lire('active_input_configurations.yml') || '';
    const actif = cle => actifs.match(new RegExp(`^\\s+"?${cle}"?:\\s*"?(.+?)"?\\s*$`, 'm'))?.[1];
    // Même ordre que RPCS3 : réglage propre au jeu, profil actif, profil par défaut.
    const source = (serie && lire(`${serie}/Default.yml`)) || lire(`global/${(serie && actif(serie)) || actif('global') || 'Default'}.yml`) || lire('global/Default.yml');
    if (!source) continue;
    fs.writeFileSync(path.join(racine, 'global', 'Borne.yml'), regler(source.replace(/^(\s*PS Button:).*$/gm, '$1 ""'), reglages));
    return 'Borne';
  }
  return null;
}
module.exports = { profilManette };
