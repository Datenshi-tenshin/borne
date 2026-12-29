// Met un jeu en pause (processus gelé) et gère le premier plan. Appels Win32 sous Windows, signaux ailleurs.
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
    entree: user32.func('uint32 __stdcall SendInput(uint32 n, void *entrees, int taille)'),
  };
}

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
  if (!w || !hwnd) return;
  w.entree(1, Buffer.alloc(40), 40);
  w.avancer(hwnd);
}

const fenetreDevant = () => (w ? w.devant() : null);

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
  const hwnd = fenetreDe(pid);
  if (!hwnd) return;
  if (w.reduite(hwnd)) w.montrer(hwnd, 9); // SW_RESTORE
  premierPlan(hwnd);
}

// Volume de Windows, par les touches multimédia.
function volume(sens) {
  const t = { plus: 0xaf, moins: 0xae, muet: 0xad }[sens];
  if (!w || !t) return false;
  for (let i = 0; i < (sens === 'muet' ? 1 : 2); i++) { w.touche(t, 0, 0, 0); w.touche(t, 0, 2, 0); }
  return true;
}

module.exports = { volume, geler, degeler, premierPlan, fenetreDevant, ramenerJeu, fenetreDe };
