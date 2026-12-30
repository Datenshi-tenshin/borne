const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const B = require('../src/bibliotheque');

function arbre(fichiers) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'borne-'));
  for (const [f, c] of Object.entries(fichiers)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c); }
  return d;
}
test('titres lisibles', () => {
  assert.equal(B.titre('Phare_Perdu (Europe) [!]'), 'Phare Perdu');
  assert.equal(B.titre('Quest, The (USA)'), 'The Quest');
  assert.equal(B.titre('Saga (France) (Disc 2)'), 'Saga (disque 2)');
});
test('pistes, disques et jaquettes regroupés', () => {
  const d = arbre({
    'psx/A.cue': 'FILE "A (Track 1).bin" BINARY\n', 'psx/A (Track 1).bin': '', 'psx/A.png': '',
    'ps1/B/B.m3u': 'B1.cue\nB2.cue\n', 'ps1/B/B1.cue': 'FILE B1.bin BINARY', 'ps1/B/B1.bin': '', 'ps1/B/B2.cue': '', 'ps1/seul.bin': '',
    'ps3/Mon jeu/PS3_GAME/USRDIR/EBOOT.BIN': '', 'nes/lisezmoi.txt': '', 'inconnu/x.iso': '',
  });
  const j = B.scanner([{ chemin: d }, { chemin: path.join(d, 'absent') }]);
  assert.deepEqual(j.map(x => `${x.systeme}:${x.titre}`).sort(), ['ps1:A', 'ps1:B', 'ps1:seul', 'ps3:Mon jeu']);
  assert.match(j.find(x => x.titre === 'A').image, /^file:.*A\.png$/);
});
test('commande : le chemin du jeu reste un seul argument', () => {
  const [, a] = B.commande({ type: 'app', id: 'pcsx2', exe: 'x' }, "/j/L'été $& (1).iso");
  assert.equal(a.at(-1), "/j/L'été $& (1).iso");
});
test('moteur manquant : un conseil est donné', () => {
  const s = B.etatMoteurs({ dossierMoteurs: '/absent' }).find(x => x.id === 'wiiu');
  assert.equal(s.pret, null); assert.equal(s.conseil.nom, 'Cemu');
});

test('PS3 : titre et images lus dans une ISO et dans un dossier', () => {
  const S = 2048, png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from('image')]);
  const sfo = Buffer.alloc(64); sfo.writeUInt32BE(0x00505346, 0); sfo.writeUInt32LE(36, 8); sfo.writeUInt32LE(44, 12); sfo.writeUInt32LE(1, 16);
  sfo.writeUInt16LE(0x0204, 22); sfo.writeUInt32LE(9, 24); sfo.write('TITLE\0', 36); sfo.write('Mon Été\0', 44);
  const rec = (nom, sect, taille) => { const b = Buffer.alloc(34 + nom.length + (nom.length % 2 ? 0 : 1)); b[0] = b.length; b.writeUInt32LE(sect, 2); b.writeUInt32LE(taille, 10); b[32] = nom.length; b.write(nom, 33); return b; };
  const iso = Buffer.alloc(24 * S);
  iso.write('CD001', 16 * S + 1); rec('\0', 18, S).copy(iso, 16 * S + 156);
  rec('PS3_GAME', 19, S).copy(iso, 18 * S);
  Buffer.concat([rec('PARAM.SFO;1', 20, sfo.length), rec('ICON0.PNG;1', 21, png.length), rec('PIC1.PNG;1', 22, 9)]).copy(iso, 19 * S);
  sfo.copy(iso, 20 * S); png.copy(iso, 21 * S);
  const d = arbre({ 'x/jeu.iso': iso, 'x/casse.iso': 'pas une iso', 'x/D/PS3_GAME/PARAM.SFO': sfo, 'cache/x': '' });
  const seul = B.scanner([{ chemin: path.join(d, 'x/jeu.iso'), systeme: 'ps3' }], path.join(d, 'cache'));
  assert.equal(seul.length, 1); assert.equal(seul[0].titre, 'Mon Été'); assert.match(seul[0].image, /icone\.png$/);
  assert.equal(seul[0].fond, null); // image illisible, donc ignorée
  const tous = B.scanner([{ chemin: path.join(d, 'x'), systeme: 'ps3' }], path.join(d, 'cache'));
  assert.deepEqual(tous.map(j => j.titre).sort(), ['Mon Été', 'Mon Été', 'casse']);
});

test('RPCS3 : profil de manette copié sans le bouton PS', () => {
  const { profilManette } = require('../src/rpcs3');
  const profil = 'Player 1 Input:\n  Handler: DualSense\n  Config:\n    Start: Options\n    PS Button: PS Button\n    Cross: Cross\n';
  const d = arbre({ 'rpcs3.exe': '', 'config/input_configs/active_input_configurations.yml': 'Active Configurations:\n  global: Salon\n', 'config/input_configs/global/Salon.yml': profil, 'config/input_configs/global/Default.yml': 'autre' });
  assert.equal(profilManette(path.join(d, 'rpcs3.exe'), 'BLES00599'), 'Borne');
  const lu = f => fs.readFileSync(path.join(d, 'config/input_configs/global', f), 'utf8');
  assert.equal(lu('Borne.yml'), profil.replace('PS Button: PS Button', 'PS Button: ""'));
  assert.equal(lu('Salon.yml'), profil);
  assert.equal(profilManette(path.join(arbre({ x: '' }), 'rpcs3.exe')), null);
});

test('RPCS3 : une manette déclarée comme accessoire redevient ordinaire, sauf dans le profil du jeu', () => {
  const { profilManette } = require('../src/rpcs3');
  const bloc = (n, t, v, p) => `Player ${n} Input:\n  Handler: DualShock 4\n  Config:\n    Cross: Cross\n    Device Class Type: ${t}\n    Vendor ID: ${v}\n    Product ID: ${p}\n  Buddy Device: ""\n`;
  for (const nl of ['\n', '\r\n']) {
    const x = s => s.replaceAll('\n', nl), faux = x(bloc(1, 40961, 4794, 1184) + bloc(2, 40961, 4794, 1184)), guitare = x(bloc(1, 1, 4794, 256));
    const d = arbre({ 'rpcs3.exe': '', 'config/input_configs/global/Default.yml': faux, 'config/input_configs/BLES00001/Default.yml': faux });
    const lancer = serie => { profilManette(path.join(d, 'rpcs3.exe'), serie, { type: 'dualshock4' }); return fs.readFileSync(path.join(d, 'config/input_configs/global/Borne.yml'), 'utf8'); };
    assert.equal(lancer('BLES00599'), x(bloc(1, 0, 0, 0) + bloc(2, 40961, 4794, 1184)));
    assert.equal(lancer('BLES00001'), faux);
    fs.writeFileSync(path.join(d, 'config/input_configs/global/Default.yml'), guitare); assert.equal(lancer(), guitare);
  }
});

test('trophées RPCS3 : rang, état et nom', () => {
  const { trophees } = require('../src/trophees');
  const T = [[0, 1, 0], [1, 2, 1], [2, 4, 1]], b = Buffer.alloc(112 + T.length * (96 + 112));
  b.writeUInt32BE(0x818f54ad, 0); b.writeUInt32BE(2, 8);
  [[4, 0x50, 112], [6, 0x60, 112 + T.length * 96]].forEach(([type, taille, debut], t) => {
    const h = 48 + t * 32; b.writeUInt32BE(type, h); b.writeUInt32BE(taille, h + 4); b.writeUInt32BE(T.length, h + 12); b.writeBigUInt64BE(BigInt(debut), h + 16);
    T.forEach(([id, rang, ok], i) => { const e = debut + i * (taille + 16) + 16; b.writeUInt32BE(id, e); b.writeUInt32BE(type === 4 ? rang : ok, e + 4); });
  });
  const xml = '<!--sig--><trophyconf><trophy id="000" hidden="no" ttype="P" pid="-1"><name>Tout</name><detail>A</detail></trophy><trophy id="001" hidden="yes" ttype="G" pid="000"><name>Feu &amp; glace</name><detail>B</detail></trophy></trophyconf>';
  const d = arbre({ 'rpcs3.exe': '', 'dev_hdd0/home/00000001/trophy/NPWR00001_00/TROPUSR.DAT': b, 'dev_hdd0/home/00000001/trophy/NPWR00001_00/TROPCONF.SFM': xml });
  const r = trophees(path.join(d, 'rpcs3.exe'), ['NPWR00001_00']);
  assert.deepEqual(r.compte, { platine: 0, or: 1, argent: 0, bronze: 1 });
  assert.deepEqual(r.liste[1], { rang: 'or', obtenu: true, nom: 'Feu & glace', detail: 'B', cache: true });
  assert.equal(trophees(path.join(d, 'rpcs3.exe'), ['NPWR99999_00']), null);
});

test('luminosité : profil RPCS3 et messages envoyés aux manettes', () => {
  const { profilManette } = require('../src/rpcs3');
  const { couleur, rapport } = require('../ui/lumiere');
  const joueur = (r, v, b) => `Config:\r\n    Color Value R: ${r}\r\n    Color Value G: ${v}\r\n    Color Value B: ${b}\r\n    Use LED as a battery indicator: false\r\n    LED battery indicator brightness: 10\r\n`;
  const profil = joueur(0, 0, 20) + joueur(100, 50, 0);
  const d = arbre({ 'rpcs3.exe': '', 'config/input_configs/global/Default.yml': profil });
  const lu = l => { profilManette(path.join(d, 'rpcs3.exe'), null, { luminosite: l }); return fs.readFileSync(path.join(d, 'config/input_configs/global/Borne.yml'), 'utf8'); };
  assert.equal(lu(undefined), profil);
  assert.equal(lu(100), (joueur(0, 0, 255) + joueur(255, 128, 0)).replaceAll('brightness: 10', 'brightness: 100'));
  assert.match(lu(0), /B: 0\r\n[^]*R: 0\r\n/);
  assert.equal(fs.readFileSync(path.join(d, 'config/input_configs/global/Default.yml'), 'utf8'), profil);

  const v = 'Large Vibration Motor Multiplier: 100\nSmall Vibration Motor Multiplier: 80\nSwitch Vibration Motors: false\n';
  const dv = arbre({ 'rpcs3.exe': '', 'config/input_configs/global/Default.yml': v });
  const vib = r => { profilManette(path.join(dv, 'rpcs3.exe'), null, r); return fs.readFileSync(path.join(dv, 'config/input_configs/global/Borne.yml'), 'utf8'); };
  assert.equal(vib({ vibrations: false }), v.replace('100', '0').replace('80', '0'));
  assert.equal(vib({ vibrations: true }), v);

  const manette = (productId, ...ids) => ({ vendorId: 0x054c, productId, collections: [{ outputReports: ids.map(reportId => ({ reportId })) }] });
  const bleu = couleur([0, 0, 1], 100);
  const usb = rapport(manette(0x09cc, 0x05), bleu);
  assert.deepEqual([usb.length, usb[0], usb[1], ...usb.slice(6, 9)], [32, 0x05, 0x02, 0, 0, 255]);
  const bt = rapport(manette(0x09cc, 0x11, 0x12), bleu);
  assert.deepEqual([bt.length, bt[0], bt[3], ...bt.slice(8, 11)], [78, 0x11, 0x02, 0, 0, 255]);
  assert.equal(Buffer.from(bt).readUInt32LE(74), require('node:zlib').crc32(Buffer.from([0xa2, ...bt.slice(0, 74)])));
  const ds = rapport(manette(0x0ce6, 0x02), bleu);
  assert.deepEqual([ds.length, ds[0], ds[2], ...ds.slice(45)], [48, 0x02, 0x04, 0, 0, 255]);
  assert.equal(rapport(manette(0x0ce6, 0x31), bleu), null);
  assert.equal(rapport({ ...manette(0x09cc, 0x05), vendorId: 0x045e }, bleu), null);
});

test('jaquettes : le bon jeu ou rien', () => {
  const { choisir } = require('../src/jaquettes');
  const l = ['Garfield (Europe) (En,Fr).png', 'Garfield 2 (Europe).png', 'Garfield - Saving Arlene (USA).png', 'Ratchet _ Clank (USA).png', 'Ratchet _ Clank (France).png', 'Legend of Zelda, The - Ocarina of Time 3D (Europe).png', 'God of War II (Europe).png', 'God of War II (Demo) (France).png', 'Pokemon Alpha Sapphire (Europe).png'];
  assert.equal(choisir(l, ['Garfield']), l[0]);
  assert.equal(choisir(l, ['Garfield 2 (France)']), l[1]);
  assert.equal(choisir(l, ['Garfield 3']), null);
  assert.equal(choisir(l, ['Ratchet & Clank']), l[4]);
  assert.equal(choisir(l, ['The Legend of Zelda - Ocarina of Time 3D']), l[5]);
  assert.equal(choisir(l, ['God of War 2']), l[6]);
  assert.equal(choisir(l, ['ECLA', undefined, 'Pokémon Alpha Sapphire']), l[8]);
});

test('jaquettes : liste gardée en cache, renvoi vers une autre image suivi', async () => {
  const { chercher } = require('../src/jaquettes');
  const cache = arbre({ x: '' }), PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]);
  const vus = [];
  const fetch = async url => {
    vus.push(url);
    const json = o => ({ ok: true, status: 200, json: async () => o }), brut = b => ({ ok: true, status: 200, arrayBuffer: async () => b });
    if (url.endsWith('/master')) return json({ tree: [{ path: 'Named_Boxarts', sha: 'abc' }] });
    if (url.endsWith('/abc')) return json({ tree: [{ path: 'Phare (Europe).png' }, { path: 'Phare (USA).png' }] });
    return brut(url.includes('Europe') ? Buffer.from('Phare (USA).png') : PNG);
  };
  const j = { id: '/jeux/Phare.iso', systeme: 'ps2', titre: 'Phare' };
  assert.deepEqual((await chercher(j, cache, fetch)).octets, PNG);
  assert.equal(vus.length, 4);
  assert.equal(await chercher({ ...j, id: '/jeux/Autre.iso', titre: 'Autre' }, cache, fetch), null);
  assert.equal(vus.length, 4);
});

test('3DS : titre et icône lus dans un jeu non chiffré', () => {
  const smdh = Buffer.alloc(0x36c0);
  smdh.write('SMDH'); smdh.write('Blue Light', 0x208, 'utf16le'); smdh.write('Phare Bleu', 0x408, 'utf16le');
  smdh.writeUInt16LE(0xf800, 0x24c0 + 2 * 2); // 3e point : x = 0, y = 1
  const b = Buffer.alloc(0x4a00 + 0x200);
  b.write('NCSD', 0x100); b.writeUInt32LE(1, 0x120);
  b.write('NCCH', 0x300); b[0x38f] = 4; b.writeUInt32LE(1, 0x200 + 0x1a0);
  b.write('icon', 0x400); smdh.copy(b, 0x600);
  const d = arbre({ 'jeux/3ds/x.cci': b, 'cache/x': '' });
  const [j] = B.scanner([{ chemin: path.join(d, 'jeux') }], path.join(d, 'cache'));
  assert.equal(j.titre, 'Phare Bleu'); assert.equal(j.titreEn, 'Blue Light');
  const png = fs.readFileSync(require('node:url').fileURLToPath(j.icone));
  const lignes = require('node:zlib').inflateSync(png.subarray(41, png.readUInt32BE(33) + 41));
  assert.deepEqual([...lignes.subarray(145 + 1, 145 + 4)], [255, 0, 0]);
  b[0x38f] = 0; b.fill(0xa5, 0x400, 0x600); // chiffré : la table des fichiers est illisible
  const c = arbre({ 'jeux/3ds/y.cci': b, 'cache/x': '' });
  assert.equal(B.scanner([{ chemin: path.join(c, 'jeux') }], path.join(c, 'cache'))[0].icone, undefined);
});
test('PS Vita : jeux installés dans Vita3K, lancés par leur numéro, plein écran sans toucher aux réglages', () => {
  const vita = require('../src/vita'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'vita-')), exe = path.join(d, 'Vita3K.exe'), m = path.join(d, 'mémoire 1');
  const sfo = o => {
    const cles = Object.keys(o), k = Buffer.from(cles.join('\0') + '\0'), v = cles.map(c => Buffer.from(o[c] + '\0')), t = Buffer.alloc(20 + 16 * cles.length);
    t.writeUInt32BE(0x00505346, 0); t.writeUInt32LE(t.length, 8); t.writeUInt32LE(t.length + k.length, 12); t.writeUInt32LE(cles.length, 16);
    let a = 0, b = 0;
    cles.forEach((c, i) => { const e = 20 + i * 16; t.writeUInt16LE(a, e); t.writeUInt16LE(0x0204, e + 2); t.writeUInt32LE(v[i].length, e + 4); t.writeUInt32LE(v[i].length, e + 8); t.writeUInt32LE(b, e + 12); a += c.length + 1; b += v[i].length; });
    return Buffer.concat([t, k, ...v]);
  };
  const cfg = `---\nuser-id: 01\nboot-apps-full-screen: false\npref-path: "${m}"\r\n`;
  fs.writeFileSync(path.join(d, 'config.yml'), cfg);
  for (const [n, c] of [['PCSB00001', 'gd'], ['NPXS10007', 'sys']]) { const s = path.join(m, 'ux0', 'app', n, 'sce_sys'); fs.mkdirSync(s, { recursive: true }); fs.writeFileSync(path.join(s, 'param.sfo'), sfo({ CATEGORY: c, TITLE: 'Mon\nJeu' })); fs.writeFileSync(path.join(s, 'icon0.png'), 'x'); }
  const l = B.scanner([], null, exe);
  assert.deepEqual(l.map(j => [j.titre, j.serie, j.systeme, j.fond]), [['Mon Jeu', 'PCSB00001', 'psvita', null]]); assert.match(l[0].icone, /icon0\.png$/);
  assert.deepEqual(B.commande({ type: 'app', id: 'vita3k', exe }, l[0].id)[1], ['--frontend', 'sdl', '-r', 'PCSB00001']);
  const a = vita.reglages(exe, d); assert.equal(fs.readFileSync(a[1], 'utf8'), cfg.replace('screen: false', 'screen: true')); assert.equal(fs.readFileSync(path.join(d, 'config.yml'), 'utf8'), cfg);
  assert.equal(require('../src/profils').racineSauvegardes('vita3k', exe, d), path.join(m, 'ux0', 'user', '01', 'savedata'));
});

test('3DS : un jeu en clair annoncé chiffré est reconnu, un jeu vraiment chiffré est laissé tel quel', () => {
  const { drapeauFaux, corriger } = require('../src/n3ds');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'borne-3ds-'));
  const jeu = (nom, f) => {
    const b = Buffer.alloc(0x2000);
    b.write('NCSD', 0x100); b.writeUInt32LE(1, 0x120);
    b.write('NCCH', 0x300); b.writeUInt32LE(2, 0x200 + 0x1a0); b.writeUInt32LE(8, 0x200 + 0x1b0);
    b.write('.code', 0x600); b.write('IVFC', 0x1200);
    f?.(b); const c = path.join(d, nom); fs.writeFileSync(c, b); return c;
  };
  const faux = jeu('faux.3ds');
  assert.equal(drapeauFaux(faux), 0x38f);
  assert.equal(drapeauFaux(jeu('bon.3ds', b => { b[0x38f] = 4; })), null);
  assert.equal(drapeauFaux(jeu('chiffre.3ds', b => b.fill(0xa5, 0x600, 0x608))), null);
  assert.equal(drapeauFaux(jeu('romfs.3ds', b => b.fill(0xa5, 0x1200, 0x1204))), null);
  assert.equal(corriger(path.join(d, 'bon.3ds'), path.join(d, 'x')), null);
  const avant = fs.readFileSync(faux);
  try {
    const c = corriger(faux, path.join(d, 'double'));
    assert.equal(drapeauFaux(c), null);
    assert.equal(fs.readFileSync(c)[0x38f], 4);
  } catch (e) { assert.match(String(e.code), /ENOTSUP|ENOSYS|EOPNOTSUPP|EXDEV|EINVAL|ENOTTY/); assert.ok(!fs.existsSync(path.join(d, 'double'))); } // ce disque ne sait pas faire de double instantané
  assert.deepEqual(fs.readFileSync(faux), avant);
  fs.rmSync(d, { recursive: true, force: true });
});

test('RetroArch : une copie sans cœurs ne cache pas celle qui les a', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), B = require('../src/bibliotheque');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'borne-')), vide = path.join(d, 'a', 'retroarch.exe'), bon = path.join(d, 'b', 'retroarch.exe');
  const ext = { win32: 'dll', darwin: 'dylib' }[process.platform] || 'so', coeur = path.join(d, 'b', 'cores', `borneessai_libretro.${ext}`);
  fs.mkdirSync(path.dirname(coeur), { recursive: true }); fs.writeFileSync(coeur, '');
  assert.deepEqual(B.coeurDans([vide, bon], 'borneessai'), { exe: bon, coeur }); assert.equal(B.coeurDans([vide], 'borneessai'), null); assert.equal(B.coeurDans([], 'borneessai'), null);
});
