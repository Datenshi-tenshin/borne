// Volume général de l'ordinateur : lu et réglé par Core Audio sous Windows, par AppleScript sur Mac.
// Rend { niveau: 0 à 100, muet } ou null quand le niveau ne peut pas être lu.
const { execFile } = require('node:child_process');

const guid = s => { const h = s.replace(/-/g, ''), b = Buffer.from(h, 'hex'); b.subarray(0, 4).reverse(); b.subarray(4, 6).reverse(); b.subarray(6, 8).reverse(); return b; };
const ENUMERATEUR = guid('BCDE0395-E52F-467C-8E3D-C4579291692E'), IENUMERATEUR = guid('A95664D2-9614-4F35-A746-DE8DB63617E6'), IVOLUME = guid('5CDF2C82-841E-4546-9722-0CF74078229A');

// Méthodes d'un objet COM, appelées par leur rang dans sa table.
function com(koffi) {
  const P = {
    liberer: koffi.proto('uint32 __stdcall ComLiberer(void *soi)'),
    sortie: koffi.proto('int32 __stdcall ComSortie(void *soi, int32 a, int32 b, _Out_ void **objet)'),
    activer: koffi.proto('int32 __stdcall ComActiver(void *soi, const void *iid, uint32 contexte, void *rien, _Out_ void **objet)'),
    fixer: koffi.proto('int32 __stdcall ComFixer(void *soi, float niveau, void *rien)'),
    lire: koffi.proto('int32 __stdcall ComLire(void *soi, _Out_ float *niveau)'),
    fixerMuet: koffi.proto('int32 __stdcall ComFixerMuet(void *soi, int32 muet, void *rien)'),
    lireMuet: koffi.proto('int32 __stdcall ComLireMuet(void *soi, _Out_ int32 *muet)'),
  };
  const appel = (objet, rang, proto, ...a) => koffi.call(koffi.decode(koffi.decode(objet, 'void *'), rang * 8, 'void *'), P[proto], objet, ...a);
  const verifier = r => { if (r < 0) throw new Error(`Core Audio : 0x${(r >>> 0).toString(16)}`); };
  return { appel, verifier };
}
// creer : rend l'énumérateur des sorties audio.
function windows(koffi, creer) {
  const { appel, verifier } = com(koffi);
  return v => {
    const ouverts = [], garder = o => { ouverts.push(o); return o; };
    const obtenir = (objet, rang, proto, ...a) => { const s = [null]; verifier(appel(objet, rang, proto, ...a, s)); return garder(s[0]); };
    try {
      // La sortie par défaut est redemandée à chaque fois : un casque a pu être branché.
      const sortie = obtenir(garder(creer(verifier)), 4, 'sortie', 0, 1);
      const reglage = obtenir(sortie, 3, 'activer', IVOLUME, 23, null);
      const muet = [0], niveau = [0];
      verifier(appel(reglage, 15, 'lireMuet', muet));
      if (v === 'muet') verifier(appel(reglage, 14, 'fixerMuet', muet[0] ? 0 : 1, null));
      else if (typeof v === 'number') {
        verifier(appel(reglage, 7, 'fixer', v / 100, null));
        if (muet[0] && v) verifier(appel(reglage, 14, 'fixerMuet', 0, null));
      }
      verifier(appel(reglage, 9, 'lire', niveau)); verifier(appel(reglage, 15, 'lireMuet', muet));
      return { niveau: Math.round(niveau[0] * 100), muet: !!muet[0] };
    } finally { for (const o of ouverts.reverse()) appel(o, 2, 'liberer'); }
  };
}

const mac = v => new Promise(ok => {
  const avant = v === 'muet' ? ['set volume output muted not (output muted of (get volume settings))'] : typeof v === 'number' ? [`set volume output volume ${v}`, ...(v ? ['set volume output muted false'] : [])] : [];
  execFile('/usr/bin/osascript', [...avant, 'set v to get volume settings', '((output volume of v) as text) & " " & ((output muted of v) as text)'].flatMap(l => ['-e', l]), (e, s) => {
    const m = !e && s.match(/^(\d+) (true|false)/);
    ok(m ? { niveau: +m[1], muet: m[2] === 'true' } : null);
  });
});

let win = null, essai = { niveau: 40, muet: false };
async function volume(v) {
  if (typeof v === 'number') { if (!Number.isFinite(v)) return null; v = Math.min(100, Math.max(0, Math.round(v))); } else if (v !== 'muet') v = undefined;
  if (process.platform === 'darwin') return mac(v);
  if (process.platform !== 'win32') {
    if (!process.env.BORNE_VOLUME) return null;
    if (v === 'muet') essai.muet = !essai.muet; else if (v !== undefined) essai = { niveau: v, muet: v ? false : essai.muet };
    return { ...essai };
  }
  try {
    if (!win) {
      const koffi = require(require.resolve('koffi', { paths: [global.borneBase || __dirname] })), ole32 = koffi.load('ole32.dll');
      const preparer = ole32.func('int32 __stdcall CoInitializeEx(void *rien, uint32 mode)');
      const creer = ole32.func('int32 __stdcall CoCreateInstance(const void *classe, void *rien, uint32 contexte, const void *iid, _Out_ void **objet)');
      preparer(null, 2); // déjà fait par Electron : sans effet
      win = windows(koffi, verifier => { const s = [null]; verifier(creer(ENUMERATEUR, null, 23, IENUMERATEUR, s)); return s[0]; });
    }
    return win(v);
  } catch (e) { console.warn('Volume :', e.message); return null; }
}
module.exports = { volume, windows, guid };
