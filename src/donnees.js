// Où chaque émulateur range ses fichiers : à côté de son programme sous Windows, dans la Bibliothèque de la personne sur Mac.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const existe = f => fs.existsSync(f);
const mac = () => process.platform === 'darwin';
const chezMoi = (...p) => path.join(os.homedir(), ...p);
const bibliotheque = (...p) => chezMoi('Library', 'Application Support', ...p);
// Dossier qui contient l'application : /Applications pour /Applications/PCSX2.app/Contents/MacOS/PCSX2.
const autour = exe => { const i = exe.indexOf('.app/Contents/'); return i < 0 ? path.dirname(exe) : path.dirname(exe.slice(0, i + 4)); };

function rpcs3(exe) {
  const ici = path.dirname(exe);
  if (!mac()) return ici;
  const portable = path.join(ici, 'portable');
  return existe(portable) ? portable : bibliotheque('rpcs3');
}
function pcsx2(exe, documents) {
  const ici = mac() ? autour(exe) : path.dirname(exe);
  if (['portable.txt', 'portable.ini'].some(f => existe(path.join(ici, f)))) return ici;
  return mac() ? bibliotheque('PCSX2') : path.join(documents, 'PCSX2');
}
// Azahar garde l'ancien rangement s'il existe déjà.
const anciensAzahar = () => [chezMoi('.local', 'share', 'azahar-emu'), chezMoi('.config', 'azahar-emu'), chezMoi('.cache', 'azahar-emu')];
function azahar(exe) {
  const ici = path.dirname(exe), user = path.join(ici, 'user');
  if (existe(user)) return user;
  if (!mac()) return path.join(process.env.APPDATA || ici, 'Azahar');
  return anciensAzahar().some(existe) ? anciensAzahar()[0] : bibliotheque('Azahar');
}
const azaharConfig = exe => (mac() && azahar(exe) === anciensAzahar()[0] ? anciensAzahar()[1] : path.join(azahar(exe), 'config'));
function eden(exe) {
  const ici = path.dirname(exe), user = path.join(ici, 'user');
  if (existe(user)) return user;
  return mac() ? chezMoi('.local', 'share', 'eden') : path.join(process.env.APPDATA || ici, 'eden');
}
function sauvegardesRetroarch(exe) {
  const l = mac() ? [chezMoi('Documents', 'RetroArch', 'saves'), bibliotheque('RetroArch', 'saves')] : [path.join(path.dirname(exe), 'saves')];
  return l.find(existe) || null;
}
module.exports = { mac, autour, bibliotheque, rpcs3, pcsx2, azahar, azaharConfig, eden, sauvegardesRetroarch };
