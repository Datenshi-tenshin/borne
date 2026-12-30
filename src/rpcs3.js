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

// Les manettes PlayStation portent les mêmes noms de touches ; celles de Xbox ont les leurs.
const PRISES = { dualshock4: ['DualShock 4', 'DS4 Pad #1'], dualsense: ['DualSense', 'DualSense Pad #1'], xinput: ['XInput', 'XInput Pad #1'] };
const NOMS_XBOX = { Cross: 'A', Circle: 'B', Square: 'X', Triangle: 'Y', L1: 'LB', R1: 'RB', L2: 'LT', R2: 'RT', L3: 'LS', R3: 'RS', Options: 'Start', Share: 'Back', 'PS Button': 'Guide' };
const NOMS_PS = Object.fromEntries(Object.entries(NOMS_XBOX).map(([a, b]) => [b, a]));
const SEUILS = { ps: [40, 40, 33, 33, 0, 0], xbox: [7849, 8689, 4259, 4259, 30, 30] };
const CLES_SEUILS = ['Left Stick Deadzone', 'Right Stick Deadzone', 'Left Stick Anti-Deadzone', 'Right Stick Anti-Deadzone', 'Left Trigger Threshold', 'Right Trigger Threshold'];
const TOUCHES = { 'Left Stick Left': 'LS X-', 'Left Stick Down': 'LS Y-', 'Left Stick Right': 'LS X+', 'Left Stick Up': 'LS Y+', 'Right Stick Left': 'RS X-', 'Right Stick Down': 'RS Y-', 'Right Stick Right': 'RS X+', 'Right Stick Up': 'RS Y+', Start: 'Options', Select: 'Share', Square: 'Square', Cross: 'Cross', Circle: 'Circle', Triangle: 'Triangle', Left: 'Left', Down: 'Down', Right: 'Right', Up: 'Up', R1: 'R1', R2: 'R2', R3: 'R3', L1: 'L1', L2: 'L2', L3: 'L3' };

// Le joueur 1 suit la manette tenue. Ses touches choisies dans RPCS3 sont gardées, traduites si la marque change.
function adapter(profil, type) {
  const prise = PRISES[type];
  if (!prise) return profil;
  const xbox = type === 'xinput', nom = t => (xbox ? NOMS_XBOX[t] || t : t);
  const debut = profil.search(/^Player 1 Input:/m), suite = debut < 0 ? 0 : profil.indexOf('\n', debut) + 1, reste = profil.slice(suite).search(/^\S/m);
  const fin = debut < 0 ? 0 : reste < 0 ? profil.length : suite + reste;
  let bloc = debut < 0 ? '' : profil.slice(debut, fin);
  const actuel = bloc.match(/^  Handler:\s*"?(.*?)"?\s*$/m)?.[1], connu = Object.values(PRISES).find(p => p[0] === actuel);
  if (actuel === prise[0]) return profil;
  // Une manette réglée exprès autrement (SDL, volant, MMJoystick) reste comme elle est.
  if (actuel && !connu && !['Null', 'Keyboard'].includes(actuel)) return profil;
  if (!connu) {
    bloc = `Player 1 Input:\n  Handler: ${prise[0]}\n  Device: "${prise[1]}"\n  Config:\n${Object.entries(TOUCHES).map(([k, v]) => `    ${k}: ${nom(v)}\n`).join('')}${CLES_SEUILS.map((k, i) => `    ${k}: ${SEUILS[xbox ? 'xbox' : 'ps'][i]}\n`).join('')}    Color Value B: 20\n  Buddy Device: ""\n`;
    return debut < 0 ? bloc + profil : profil.slice(0, debut) + bloc + profil.slice(fin);
  }
  bloc = bloc.replace(/^(  Handler:).*$/m, `$1 ${prise[0]}`).replace(/^(  Device:).*$/m, `$1 "${prise[1]}"`);
  if (xbox !== (actuel === 'XInput')) {
    const noms = xbox ? NOMS_XBOX : NOMS_PS;
    for (const cle of [...Object.keys(TOUCHES), 'PS Button', 'Pressure Intensity Button', 'Analog Limiter Button', 'Orientation Reset Button'])
      bloc = bloc.replace(new RegExp(`^(    ${cle}: )(.+)$`, 'm'), (_, a, v) => a + v.replace(/[^",&\r]+/g, t => noms[t.trim()] || t));
    CLES_SEUILS.forEach((k, i) => { bloc = bloc.replace(new RegExp(`^(    ${k}: )\\d+`, 'm'), `$1${SEUILS[xbox ? 'xbox' : 'ps'][i]}`); });
  }
  return profil.slice(0, debut) + bloc + profil.slice(fin);
}

// À partir de 0xA000 (pistolets, tablette...), RPCS3 crée un accessoire à la place de la manette, que les jeux ignorent.
// Dans le profil général, c'est une erreur ; dans le profil d'un jeu, un choix à garder.
function ordinaire(profil) {
  const m = profil.match(/^Player 1 Input:.*\r?\n(?:(?:[ \t].*)?(?:\r?\n|$))*/m), bloc = m?.[0];
  if (!(Number(bloc?.match(/^\s+Device Class Type: (\w+)/m)?.[1]) >= 0xa000)) return profil;
  return profil.slice(0, m.index) + bloc.replace(/^(\s+(?:Device Class Type|Vendor ID|Product ID): )\w+/gm, '$10') + profil.slice(m.index + bloc.length);
}

function profilManette(exe, serie, reglages = {}) {
  const dossier = donnees.rpcs3(exe);
  const portable = path.join(dossier, 'portable');
  const base = [fs.existsSync(portable) ? portable : null, process.env.RPCS3_CONFIG_DIR, dossier].find(Boolean);
  let vide = null;
  for (const racine of [path.join(base, 'config', 'input_configs'), path.join(base, 'input_configs')]) {
    const lire = f => { try { return fs.readFileSync(path.join(racine, f), 'utf8'); } catch { return null; } };
    const actifs = lire('active_input_configurations.yml') || '';
    const actif = cle => actifs.match(new RegExp(`^\\s+"?${cle}"?:\\s*"?(.+?)"?\\s*$`, 'm'))?.[1];
    // Même ordre que RPCS3 : réglage propre au jeu, profil actif, profil par défaut.
    const propre = serie && (lire(`${serie}/Default.yml`) || (actif(serie) && lire(`global/${actif(serie)}.yml`)));
    const general = propre ? null : lire(`global/${actif('global') || 'Default'}.yml`) || lire('global/Default.yml');
    const source = propre || (general && ordinaire(general));
    if (!source) { if (!vide && fs.existsSync(racine)) vide = racine; continue; }
    fs.writeFileSync(path.join(racine, 'global', 'Borne.yml'), regler(adapter(source, reglages.type).replace(/^(\s*PS Button:).*$/gm, '$1 ""'), reglages));
    return 'Borne';
  }
  // RPCS3 n'a encore aucun réglage de manette : il ne connaîtrait que le clavier.
  const neuf = adapter('', reglages.type);
  if (!neuf) return null;
  const racine = vide || path.join(base, 'config', 'input_configs');
  fs.mkdirSync(path.join(racine, 'global'), { recursive: true });
  fs.writeFileSync(path.join(racine, 'global', 'Borne.yml'), regler(neuf, reglages));
  return 'Borne';
}
module.exports = { profilManette, adapter };
