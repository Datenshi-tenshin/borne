// Met un jeu en pause (processus gelé) et gère le premier plan. Appels Win32 sous Windows, AppKit et signaux sur Mac, signaux ailleurs.
const { execFile } = require('node:child_process');
let w = null;
if (process.platform === 'win32') {
  const koffi = require(require.resolve('koffi', { paths: [global.borneBase || __dirname] }));
  const user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll'), ntdll = koffi.load('ntdll.dll');
  const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
  const Parcours = koffi.proto('bool __stdcall Parcours(intptr hwnd, intptr param)');
  w = {
    ouvrir: kernel32.func('intptr __stdcall OpenProcess(uint32 acces, bool heriter, uint32 pid)'),
    fermer: kernel32.func('bool __stdcall CloseHandle(intptr h)'),
    geler: ntdll.func('int32 __stdcall NtSuspendProcess(intptr h)'),
    degeler: ntdll.func('int32 __stdcall NtResumeProcess(intptr h)'),
    enumerer: user32.func('EnumWindows', 'bool', [koffi.pointer(Parcours), 'intptr']),
    pidDe: user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)'),
    visible: user32.func('bool __stdcall IsWindowVisible(intptr hwnd)'),
    reduite: user32.func('bool __stdcall IsIconic(intptr hwnd)'),
    zone: user32.func('GetWindowRect', 'bool', ['intptr', koffi.out(koffi.pointer(RECT))]),
    montrer: user32.func('bool __stdcall ShowWindowAsync(intptr hwnd, int commande)'),
    devant: user32.func('intptr __stdcall GetForegroundWindow()'),
    avancer: user32.func('bool __stdcall SetForegroundWindow(intptr hwnd)'),
    touche: user32.func('void __stdcall keybd_event(uint8 touche, uint8 code, uint32 options, uintptr extra)'),
    message: user32.func('bool __stdcall PostMessageW(intptr hwnd, uint32 msg, uintptr w, intptr l)'),
    texte: user32.func('int __stdcall GetWindowTextW(intptr hwnd, void *texte, int max)'),
    entree: user32.func('uint32 __stdcall SendInput(uint32 n, void *entrees, int taille)'),
  };
}

// Sur Mac : passer d'une application à l'autre par AppKit, qui ne demande aucune autorisation.
let m = null;
if (process.platform === 'darwin') {
  try {
    const koffi = require(require.resolve('koffi', { paths: [global.borneBase || __dirname] }));
    const objc = koffi.load('/usr/lib/libobjc.A.dylib');
    const classe = objc.func('void *objc_getClass(const char *nom)'), sel = objc.func('void *sel_registerName(const char *nom)');
    const envoi = (retour, ...types) => objc.func('objc_msgSend', retour, ['void *', 'void *', ...types]);
    const objet = envoi('void *'), objetInt = envoi('void *', 'int'), entier = envoi('int'), option = envoi('bool', 'ulong'), repond = envoi('bool', 'void *'), ceder = envoi('void', 'void *');
    const appli = pid => objetInt(classe('NSRunningApplication'), sel('runningApplicationWithProcessIdentifier:'), pid);
    const cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics'), cf = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
    const listeFenetres = cg.func('void *CGWindowListCopyWindowInfo(uint32 option, uint32 fenetre)'), liberer = cf.func('void CFRelease(void *objet)');
    const rang = envoi('void *', 'ulong'), combien = envoi('ulong'), cherche = envoi('void *', 'void *'), chaine = envoi('void *', 'str');
    const valeur = (d, cle) => cherche(d, sel('objectForKey:'), chaine(classe('NSString'), sel('stringWithUTF8String:'), cle));
    const nombre = (d, cle) => { const n = d && valeur(d, cle); return n ? entier(n, sel('intValue')) : 0; };
    m = {
      // Surface de la plus grande fenêtre d'un programme : à l'écran en ce moment, ou n'importe où (autre bureau compris).
      surface: (pid, ici) => {
        const l = listeFenetres(ici ? 1 : 0, 0);
        if (!l) return 0;
        try {
          let max = 0;
          for (let i = 0, n = Number(combien(l, sel('count'))); i < n; i++) {
            const f = rang(l, sel('objectAtIndex:'), i);
            if (nombre(f, 'kCGWindowOwnerPID') !== pid) continue;
            const b = valeur(f, 'kCGWindowBounds');
            max = Math.max(max, nombre(b, 'Width') * nombre(b, 'Height'));
          }
          return max;
        } finally { liberer(l); }
      },
      // Place de la plus grande fenêtre à l'écran : elle change tant que macOS fait glisser les bureaux.
      cadre: pid => {
        const l = listeFenetres(1, 0);
        if (!l) return null;
        try {
          let max = 0, ou = null;
          for (let i = 0, n = Number(combien(l, sel('count'))); i < n; i++) {
            const f = rang(l, sel('objectAtIndex:'), i);
            if (nombre(f, 'kCGWindowOwnerPID') !== pid) continue;
            const b = valeur(f, 'kCGWindowBounds'), s = nombre(b, 'Width') * nombre(b, 'Height');
            if (s > max) { max = s; ou = `${nombre(b, 'X')},${nombre(b, 'Y')}`; }
          }
          return ou;
        } finally { liberer(l); }
      },
      devant: () => { const a = objet(objet(classe('NSWorkspace'), sel('sharedWorkspace')), sel('frontmostApplication')); return a ? entier(a, sel('processIdentifier')) : null; },
      activer: pid => {
        const a = appli(pid);
        if (!a) return false;
        // Depuis macOS 14, l'application devant doit laisser sa place.
        const moi = objet(classe('NSApplication'), sel('sharedApplication')), s = sel('yieldActivationToApplication:');
        if (repond(moi, sel('respondsToSelector:'), s)) ceder(moi, s, a);
        return option(a, sel('activateWithOptions:'), 3);
      },
    };
  } catch (e) { console.warn('Premier plan indisponible :', e.message); }
}
// Où en est la fenêtre d'un jeu sur Mac : 'absente', 'ailleurs' (ouverte sur un autre bureau) ou 'visible'.
function affichage(pid) {
  if (!m || m.surface(pid, false) < 30000) return 'absente';
  return m.surface(pid, true) >= 30000 && m.devant() === pid ? 'visible' : 'ailleurs';
}
const cadre = pid => (m ? m.cadre(pid) : null);
const osascript = (...lignes) => execFile('/usr/bin/osascript', lignes.flatMap(l => ['-e', l]), e => { if (e) console.warn('osascript :', e.message); });

function surProcessus(pid, action) {
  const h = w.ouvrir(0x0800, false, pid); // PROCESS_SUSPEND_RESUME
  if (!h) return false;
  try { return w[action](h) === 0; } finally { w.fermer(h); }
}
const signal = (pid, s) => { try { return process.kill(pid, s); } catch { return false; } };
const geler = pid => (w ? surProcessus(pid, 'geler') : signal(pid, 'SIGSTOP'));
const degeler = pid => (w ? surProcessus(pid, 'degeler') : signal(pid, 'SIGCONT'));

// Windows réserve le premier plan au programme qui vient de recevoir une entrée : on en envoie une vide (INPUT de 40 octets).
function premierPlan(hwnd) {
  if (m && hwnd) return m.activer(hwnd);
  if (!w || !hwnd) return;
  w.entree(1, Buffer.alloc(40), 40);
  w.avancer(hwnd);
}

// Une fenêtre sous Windows, le numéro d'une application sur Mac.
const fenetreDevant = () => (w ? w.devant() : m ? m.devant() : null);

// La plus grande fenêtre visible du jeu.
function fenetreDe(pid) {
  if (!w) return null;
  let trouvee = null, aire = 0;
  w.enumerer(hwnd => {
    const p = [0], r = {};
    w.pidDe(hwnd, p);
    if (p[0] === pid && w.visible(hwnd) && w.zone(hwnd, r)) {
      const a = w.reduite(hwnd) ? 1 : (r.right - r.left) * (r.bottom - r.top);
      if (a > aire) { aire = a; trouvee = hwnd; }
    }
    return true;
  }, 0);
  return trouvee;
}
function ramenerJeu(pid) {
  if (m) return m.activer(pid);
  const hwnd = fenetreDe(pid);
  if (!hwnd) return;
  if (w.reduite(hwnd)) w.montrer(hwnd, 9); // SW_RESTORE
  premierPlan(hwnd);
}

// Volume de l'ordinateur : réglage du système sur Mac, touches multimédia sous Windows.
function volume(sens) {
  if (process.platform === 'darwin') {
    if (!['plus', 'moins', 'muet'].includes(sens)) return false;
    osascript(sens === 'muet' ? 'set volume output muted not (output muted of (get volume settings))' : `set volume output volume ((output volume of (get volume settings)) ${sens === 'plus' ? '+' : '-'} 6)`);
    return true;
  }
  const t = { plus: 0xaf, moins: 0xae, muet: 0xad }[sens];
  if (!w || !t) return false;
  for (let i = 0; i < (sens === 'muet' ? 1 : 2); i++) { w.touche(t, 0, 0, 0); w.touche(t, 0, 2, 0); }
  return true;
}

// Demande au jeu de se fermer, comme la croix de sa fenêtre. Hors de Windows (essais), des signaux en tiennent lieu.
function demanderFermeture(pid) {
  if (!w) return signal(pid, 'SIGTERM');
  const hwnd = fenetreDe(pid);
  return !!hwnd && w.message(hwnd, 0x0010, 0, 0); // WM_CLOSE
}
function titre(pid) {
  if (!w) return ' | ';
  const hwnd = fenetreDe(pid), b = Buffer.alloc(1024);
  return hwnd ? b.toString('utf16le', 0, w.texte(hwnd, b, 512) * 2) : '';
}
// Combinaison de touches (codes Windows), envoyée seulement si le jeu est bien au premier plan.
async function touches(pid, codes) {
  if (!w) return signal(pid, codes.at(-1) === 0x79 ? 'SIGUSR2' : 'SIGUSR1');
  const attendre = ms => new Promise(ok => setTimeout(ok, ms));
  for (let i = 0; i < 5; i++) {
    const hwnd = fenetreDe(pid), p = [0];
    if (hwnd) { w.pidDe(w.devant(), p); if (p[0] !== pid) { ramenerJeu(pid); await attendre(300); w.pidDe(w.devant(), p); } }
    if (p[0] === pid) {
      for (const c of codes) w.touche(c, 0, 0, 0);
      await attendre(60);
      for (const c of [...codes].reverse()) w.touche(c, 0, 2, 0);
      return true;
    }
    await attendre(300);
  }
  return false;
}

const eteindreMac = () => osascript('tell application "System Events" to shut down');

// Niveau de la première manette Xbox sans fil, de 0 (vide) à 3 (pleine), ou null.
let batterie = null;
function batterieXbox() {
  if (!w) return null;
  try {
    batterie ??= require(require.resolve('koffi', { paths: [global.borneBase || __dirname] })).load('xinput1_4.dll').func('uint32 __stdcall XInputGetBatteryInformation(uint32 joueur, uint8 type, void *infos)');
    for (let i = 0; i < 4; i++) { const b = Buffer.alloc(2); if (batterie(i, 0, b) === 0 && [2, 3].includes(b[0])) return b[1]; }
  } catch { /* absent de ce Windows */ }
  return null;
}
// Sur Mac, elle est dans l'Info.plist de l'application, avec le numéro de construction de RPCS3.
function versionMac(exe) {
  try {
    const t = require('node:fs').readFileSync(exe.split('/MacOS/')[0] + '/Info.plist', 'latin1'), de = cle => t.match(new RegExp(`<key>${cle}</key>\\s*<string>([^<]+)</string>`))?.[1];
    const v = de('CFBundleShortVersionString'), c = de('CFBundleVersion');
    return v && /^\d{4,}$/.test(c || '') ? `${v}-${c}` : v || null;
  } catch { return null; }
}
// Version inscrite dans un programme, lue par Windows.
const version = exe => new Promise(ok => {
  if (process.platform === 'darwin') return ok(versionMac(exe));
  if (!w) return ok(process.env.BORNE_VERSIONS ? JSON.parse(process.env.BORNE_VERSIONS)[require('node:path').basename(exe)] : null);
  require('node:child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '$v=(Get-Item -LiteralPath $env:BORNE_EXE).VersionInfo; $v.ProductVersion; $v.FileVersion'], { env: { ...process.env, BORNE_EXE: exe }, windowsHide: true, timeout: 15000 }, (e, s) => ok(e ? null : s.trim().split(/\r?\n/).find(l => /\d+\.\d+/.test(l)) || null));
});

module.exports = { affichage, cadre, eteindreMac, batterieXbox, version, demanderFermeture, titre, touches, volume, geler, degeler, premierPlan, fenetreDevant, ramenerJeu, fenetreDe };
