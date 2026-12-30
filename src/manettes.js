// Réglages de manette des émulateurs : savoir ce qui est réglé, le régler pour toutes les manettes, revenir en arrière.
// Seules les lignes de manette changent. RPCS3, lui, est adapté à chaque lancement (rpcs3.js).
const fs = require('node:fs');
const path = require('node:path');
const donnees = require('./donnees');
const { psp } = require('./ppsspp');

const lire = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const ecrire = (f, t) => { fs.writeFileSync(`${f}.tmp-borne`, t); fs.renameSync(`${f}.tmp-borne`, f); };
const echapper = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Lignes « clé = valeur » d'une section. Une valeur null retire la clé ; le reste du fichier ne bouge pas.
function partie(texte, section) {
  const m = texte.match(new RegExp(`^\\ufeff?\\[${echapper(section)}\\][^\\n]*(?:\\n|$)`, 'm'));
  if (!m) return null;
  const debut = m.index + m[0].length, suite = texte.slice(debut).search(/^\[/m);
  return [debut, suite < 0 ? texte.length : debut + suite];
}
const ligneDe = cle => new RegExp(`^${echapper(cle)}[ \\t]*=[ \\t]*(.*?)[ \\t]*(?:\\r?\\n|$)`, 'm');
const valeur = (texte, section, cle) => { const p = partie(texte, section); return p ? texte.slice(...p).match(ligneDe(cle))?.[1] ?? null : null; };
function poser(texte, section, valeurs, egal = '=') {
  const fin = texte.includes('\r\n') ? '\r\n' : '\n';
  let p = partie(texte, section);
  if (!p) { texte += `${texte && !texte.endsWith('\n') ? fin : ''}${texte ? fin : ''}[${section}]${fin}`; p = [texte.length, texte.length]; }
  let corps = texte.slice(...p);
  for (const [cle, v] of Object.entries(valeurs)) {
    const re = ligneDe(cle);
    if (v === null) corps = corps.replace(re, '');
    else if (re.test(corps)) corps = corps.replace(re, () => `${cle}${egal}${v}${fin}`);
    else { const utile = corps.trimEnd(); corps = `${utile}${utile ? fin : ''}${cle}${egal}${v}${fin}${corps.slice(utile.length).replace(/^\r?\n/, '')}`; }
  }
  return texte.slice(0, p[0]) + corps + texte.slice(p[1]);
}

const TOUCHES_PS2 = {
  Up: 'DPadUp', Right: 'DPadRight', Down: 'DPadDown', Left: 'DPadLeft', Triangle: 'FaceNorth', Circle: 'FaceEast', Cross: 'FaceSouth', Square: 'FaceWest', Select: 'Back', Start: 'Start',
  L1: 'LeftShoulder', L2: '+LeftTrigger', R1: 'RightShoulder', R2: '+RightTrigger', L3: 'LeftStick', R3: 'RightStick',
  LUp: '-LeftY', LRight: '+LeftX', LDown: '+LeftY', LLeft: '-LeftX', RUp: '-RightY', RRight: '+RightX', RDown: '+RightY', RLeft: '-RightX', LargeMotor: 'LargeMotor', SmallMotor: 'SmallMotor',
};
// « maptype:all » : Azahar accepte alors n'importe quelle manette, sans tenir compte de son identifiant.
const sdl = p => `"api:controller,${p},engine:sdl,guid:0,maptype:all,port:0"`;
const TOUCHES_3DS = {
  ...Object.fromEntries(Object.entries({ a: 1, b: 0, x: 3, y: 2, up: 11, down: 12, left: 13, right: 14, l: 9, r: 10, start: 6, select: 4 }).map(([k, n]) => [`button_${k}`, sdl(`button:${n}`)])),
  button_zl: sdl('axis:4,direction:+,threshold:0.5'), button_zr: sdl('axis:5,direction:+,threshold:0.5'),
  circle_pad: sdl('axis_x:0,axis_y:1,deadzone:0.1'), c_stick: sdl('axis_x:2,axis_y:3,deadzone:0.1'),
};

// Pour chaque émulateur réglable par Borne : son fichier, ce qu'il faut y écrire, et s'il l'est déjà.
const REGLABLES = {
  pcsx2: {
    fichier: (exe, documents) => path.join(donnees.pcsx2(exe, documents), 'inis', 'PCSX2.ini'),
    valeurs: () => [['InputSources', { SDL: 'true' }], ['Pad1', { Type: 'DualShock2', ...Object.fromEntries(Object.entries(TOUCHES_PS2).map(([k, v]) => [k, `SDL-0/${v}`])) }]],
    egal: ' = ',
    toutes: t => /^true$/i.test(valeur(t, 'InputSources', 'SDL') ?? 'true') && ['Cross', 'Circle', 'Start', 'Up', 'LUp'].every(k => /^SDL-0\//.test(valeur(t, 'Pad1', k) || '')),
  },
  azahar: {
    fichier: exe => path.join(donnees.azaharConfig(exe), 'qt-config.ini'),
    valeurs: t => {
      const n = 1 + (parseInt(valeur(t, 'Controls', 'profile'), 10) || 0);
      return [['Controls', {
        ...(valeur(t, 'Controls', 'profiles\\size') ? {} : { 'profiles\\1\\name': 'Default', 'profiles\\1\\name\\default': 'true', 'profiles\\size': '1' }),
        ...Object.fromEntries(Object.entries(TOUCHES_3DS).flatMap(([k, v]) => [[`profiles\\${n}\\${k}\\default`, 'false'], [`profiles\\${n}\\${k}`, v]])),
      }]];
    },
    egal: '=',
    toutes: t => {
      const n = 1 + (parseInt(valeur(t, 'Controls', 'profile'), 10) || 0);
      return ['button_a', 'button_b', 'button_start', 'button_up', 'circle_pad'].every(k => { const v = valeur(t, 'Controls', `profiles\\${n}\\${k}`) || ''; return /engine:sdl/.test(v) && /api:controller/.test(v) && /maptype:all/.test(v); });
    },
  },
};

// 'toutes' : n'importe quelle manette. 'aregler' : Borne peut le faire. 'main' : à régler dans l'émulateur. 'absent' : jamais ouvert.
function etat(id, exe, documents) {
  const r = REGLABLES[id];
  if (r) { const t = lire(r.fichier(exe, documents)); return t === null ? 'absent' : r.toutes(t) ? 'toutes' : 'aregler'; }
  if (['rpcs3', 'vita3k', 'retroarch', 'xemu', 'xenia'].includes(id)) return 'toutes';
  // PPSSPP : 10- et 20- sont les manettes, 1- le clavier. Sans fichier, il connaît déjà les manettes courantes.
  if (id === 'ppsspp') { const t = lire(path.join(psp(exe, documents), 'SYSTEM', 'controls.ini')); return t === null || /^Cross\s*=.*\b(?:10|20)-/m.test(t) ? 'toutes' : 'main'; }
  if (id === 'eden') { const t = lire(path.join(donnees.eden(exe), 'config', 'qt-config.ini')); return t && /^player_0_button_a=.*engine:(?!keyboard)/m.test(t) ? 'regle' : 'main'; }
  return 'main';
}

// memo : dossier où Borne garde les anciennes lignes, pour pouvoir les remettre.
const memoDe = (memo, id) => path.join(memo, `${id}.json`);
function configurer(id, exe, documents, memo) {
  const r = REGLABLES[id], f = r?.fichier(exe, documents), t = f && lire(f);
  if (typeof t !== 'string') return { erreur: "Ouvre cet émulateur une première fois, puis réessaie." };
  const valeurs = r.valeurs(t);
  fs.mkdirSync(memo, { recursive: true });
  fs.copyFileSync(f, path.join(memo, `${id}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.ini`));
  // Un deuxième réglage ne remplace pas les lignes d'origine.
  if (lire(memoDe(memo, id)) === null) ecrire(memoDe(memo, id), JSON.stringify(valeurs.map(([s, v]) => [s, Object.fromEntries(Object.keys(v).map(k => [k, valeur(t, s, k)]))]), null, 1));
  ecrire(f, valeurs.reduce((x, [s, v]) => poser(x, s, v, r.egal), t));
  return { ok: true };
}
function remettre(id, exe, documents, memo) {
  const r = REGLABLES[id], f = r?.fichier(exe, documents), t = f && lire(f), avant = lire(memoDe(memo, id));
  if (typeof t !== 'string' || avant === null) return { erreur: "Il n'y a pas d'anciens réglages à remettre." };
  ecrire(f, JSON.parse(avant).reduce((x, [s, v]) => poser(x, s, v, r.egal), t));
  fs.rmSync(memoDe(memo, id));
  return { ok: true };
}
const modifie = (id, memo) => lire(memoDe(memo, id)) !== null;
module.exports = { etat, configurer, remettre, modifie, poser, valeur };
