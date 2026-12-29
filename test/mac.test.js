// Emplacements propres au Mac. Le système est simulé : ces essais tournent partout.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const maison = fs.mkdtempSync(path.join(os.tmpdir(), 'borne-mac-'));
process.env.HOME = process.env.USERPROFILE = maison;
Object.defineProperty(process, 'platform', { value: 'darwin' });
const B = require('../src/bibliotheque');
const D = require('../src/donnees');
const P = require('../src/profils');
const image = require('../src/image');
const vita = require('../src/vita');
const { explorer } = require('../src/explorer');
const { creer } = require('../src/reprise');
test.after(() => fs.rmSync(maison, { recursive: true, force: true }));

const poser = (f, texte = '') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, texte); return f; };
const app = (dir, nom, exe, contenu) => {
  if (exe) poser(path.join(dir, nom, 'Contents', 'Info.plist'), `<plist><dict><key>CFBundleExecutable</key>\n<string>${exe}</string></dict></plist>`);
  return poser(path.join(dir, nom, 'Contents', 'MacOS', exe || 'x'), contenu);
};
const soutien = path.join(maison, 'Library', 'Application Support');
const moteurs = path.join(maison, 'Emulateurs');

test('Mac : trouve les applications, la version la plus récente, et les cœurs de RetroArch', () => {
  app(moteurs, 'PCSX2-v2.8.2.app', 'PCSX2');
  const recent = app(moteurs, 'PCSX2-v2.10.0.app', 'PCSX2');
  const r = app(path.join(moteurs, 'ps3'), 'RPCS3.app', 'rpcs3');
  const ra = app(moteurs, 'RetroArch.app', 'RetroArch');
  const coeur = poser(path.join(soutien, 'RetroArch', 'cores', 'snes9x_libretro.dylib'));
  const l = B.etatMoteurs({ dossierMoteurs: moteurs }), de = id => l.find(s => s.id === id);
  assert.equal(de('ps2').pret.exe, recent);
  assert.equal(de('ps3').pret.exe, r);
  assert.deepEqual([de('snes').pret.exe, de('snes').pret.coeur], [ra, coeur]);
  assert.equal(de('xbox360').pret, null);
  assert.equal(de('xbox360').conseil.absent, true);
  assert.equal(de('pc').nom, 'Mac');
});
test('Mac : une application choisie à la main donne son programme', () => {
  const exe = app(maison, 'Autre.app', 'dolphin-emu');
  assert.equal(B.programmeDe(path.join(maison, 'Autre.app')), exe);
  assert.equal(B.programmeDe(path.join(maison, 'Rien.app')), null);
});
test('Mac : les données sont dans la Bibliothèque, ou à côté en mode portable', () => {
  const docs = path.join(maison, 'Documents'), exe = '/Applications/PCSX2.app/Contents/MacOS/PCSX2';
  assert.equal(D.pcsx2(exe, docs), path.join(soutien, 'PCSX2'));
  assert.deepEqual(P.dossiers('pcsx2', exe, docs), [path.join(soutien, 'PCSX2', 'memcards'), path.join(soutien, 'PCSX2', 'sstates')]);
  const portable = app(path.join(maison, 'p'), 'PCSX2.app', 'PCSX2');
  poser(path.join(maison, 'p', 'portable.txt'));
  assert.equal(D.pcsx2(portable, docs), path.join(maison, 'p'));
  assert.equal(D.rpcs3('/Applications/RPCS3.app/Contents/MacOS/rpcs3'), path.join(soutien, 'rpcs3'));
  assert.equal(D.eden('/Applications/eden.app/Contents/MacOS/eden'), path.join(maison, '.local', 'share', 'eden'));
  const az = '/Applications/Azahar.app/Contents/MacOS/azahar';
  assert.deepEqual([D.azahar(az), D.azaharConfig(az)], [path.join(soutien, 'Azahar'), path.join(soutien, 'Azahar', 'config')]);
  fs.mkdirSync(path.join(maison, '.config', 'azahar-emu'), { recursive: true });
  assert.deepEqual([D.azahar(az), D.azaharConfig(az)], [path.join(maison, '.local', 'share', 'azahar-emu'), path.join(maison, '.config', 'azahar-emu')]);
  assert.equal(vita.lieux('/Applications/Vita3K.app/Contents/MacOS/Vita3K').memoire, path.join(soutien, 'Vita3K', 'Vita3K', 'fs'));
});
test('Mac : RetroArch enregistre dans Documents, ou dans la Bibliothèque', () => {
  const exe = '/Applications/RetroArch.app/Contents/MacOS/RetroArch', docs = path.join(maison, 'Documents');
  assert.equal(P.racineSauvegardes('retroarch', exe, docs), null);
  const d = path.join(docs, 'RetroArch', 'saves');
  fs.mkdirSync(d, { recursive: true });
  assert.equal(P.racineSauvegardes('retroarch', exe, docs), d);
});
test('Mac : PCSX2 ne reçoit « -gamecfg » que s\'il le connaît', () => {
  const sortie = path.join(maison, 'sortie'), jeu = { id: path.join(maison, 'jeu.iso') };
  fs.mkdirSync(sortie, { recursive: true });
  const stable = app(path.join(maison, 'a'), 'PCSX2.app', 'PCSX2', 'binaire'), neuf = app(path.join(maison, 'b'), 'PCSX2.app', 'PCSX2', Buffer.from('..-gamecfg..', 'utf16le'));
  assert.deepEqual(image.appliquer({ id: 'pcsx2', exe: stable }, jeu, { resolution: '2' }, sortie, maison), []);
  assert.equal(image.appliquer({ id: 'pcsx2', exe: neuf }, jeu, { resolution: '2' }, sortie, maison)[0], '-gamecfg');
});
test('Mac : mise en veille réservée à PCSX2', () => {
  const r = creer(path.join(maison, 'reprises'), maison);
  assert.equal(r.preparer('rpcs3', '/x/rpcs3', 'jeu', 'p', []), null);
  assert.ok(r.preparer('pcsx2', '/x/PCSX2', 'jeu', 'p', ['--', 'jeu']));
});
test('Mac : une application se choisit comme un fichier, et compte comme un jeu Mac', () => {
  const d = path.join(maison, 'jeux', 'pc');
  app(d, 'Mon Jeu.app', 'jeu');
  fs.mkdirSync(path.join(d, 'Dossier'));
  const e = explorer(d, ['app'], []);
  assert.deepEqual([e.dossiers.map(x => x.nom), e.fichiers.map(x => x.nom)], [['Dossier'], ['Mon Jeu.app']]);
  assert.deepEqual(explorer(d, ['iso'], []).fichiers, []);
  assert.deepEqual(B.scanner([{ chemin: path.join(maison, 'jeux') }]).map(j => [j.titre, j.systeme]), [['Mon Jeu', 'pc']]);
  assert.equal(B.scanner([{ chemin: path.join(d, 'Mon Jeu.app'), systeme: 'pc' }]).length, 1);
});
test('Mac : Dolphin se ferme sans poser de question', () => {
  assert.deepEqual(B.commande({ type: 'app', id: 'dolphin', exe: '/x/Dolphin' }, 'jeu.wbfs')[1].slice(-3), ['-b', '-e', 'jeu.wbfs']);
  assert.ok(B.commande({ type: 'app', id: 'dolphin', exe: '/x/Dolphin' }, 'jeu.wbfs')[1].includes('Dolphin.Interface.ConfirmStop=False'));
});
test('DS : la partie la plus récente choisit le cœur, sauf si la personne a choisi', () => {
  const s = B.etatMoteurs({ dossierMoteurs: moteurs }).find(x => x.id === 'nds');
  assert.equal(s.pret, null); // aucun cœur DS posé
  const coeurs = path.join(soutien, 'RetroArch', 'cores'), saves = path.join(maison, 'saves');
  for (const c of ['melonds', 'noods']) poser(path.join(coeurs, `${c}_libretro.dylib`));
  const nds = B.etatMoteurs({ dossierMoteurs: moteurs }).find(x => x.id === 'nds'), cle = (jeu, choix, d = saves) => B.moteurPour(nds, jeu, choix, d).cle;
  assert.deepEqual(nds.prets.map(p => p.cle), ['core:melonds', 'core:noods']);
  assert.equal(cle('/j/Jeu (France).nds'), 'core:melonds');
  const noods = poser(path.join(saves, 'NooDS', 'Jeu (France).sav'), 'x');
  assert.equal(cle('/j/Jeu (France).nds'), 'core:noods');
  assert.equal(cle('/j/Jeu (France).nds', undefined, null), 'core:melonds');
  const melon = poser(path.join(saves, 'melonDS', 'Jeu (France).sav'), 'x');
  fs.utimesSync(noods, 100, 100); fs.utimesSync(melon, 200, 200);
  assert.equal(cle('/j/Jeu (France).nds'), 'core:melonds');
  assert.equal(cle('/j/Jeu (France).nds', 'core:noods'), 'core:noods');
  assert.equal(cle('/j/Jeu (France).nds', 'core:absent'), 'core:melonds');
});
test('Mac : version lue dans l\'application', async () => {
  const F = require('../src/fenetres');
  poser(path.join(maison, 'v', 'RPCS3.app', 'Contents', 'Info.plist'), '<key>CFBundleShortVersionString</key>\n<string>0.0.43</string><key>CFBundleVersion</key><string>20662</string>');
  assert.equal(await F.version(path.join(maison, 'v', 'RPCS3.app', 'Contents', 'MacOS', 'rpcs3')), '0.0.43-20662');
});
