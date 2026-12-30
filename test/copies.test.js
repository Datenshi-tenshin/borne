const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const C = require('../src/copies'), I = require('../src/image'), { explorer } = require('../src/explorer');

const mettre = (f, c) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); };
const voir = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'copies-'));

test('copies : seul ce que le jeu a changé, retour en arrière annulable', () => {
  const d = tmp(), r = path.join(d, 'savedata'), c = C.creer(path.join(d, 'copies')), a = path.join(r, 'JEU1', 'DATA'), autre = path.join(r, 'JEU2', 'DATA'), neuf = path.join(r, 'JEU1-B', 'DATA');
  mettre(a, 'v0'); mettre(autre, 'x');
  const jouer = f => { const s = c.avant('rpcs3', r, 'ten', 'jeu'); f(); return c.apres(s, 100); };
  assert.equal(jouer(() => {}), null); assert.equal(c.liste('ten', 'jeu').length, 0);
  jouer(() => { mettre(a, 'v1!'); mettre(neuf, 'n'); });
  jouer(() => mettre(a, 'v2!!'));
  const l = c.liste('ten', 'jeu');
  assert.deepEqual(l.map(x => x.genre), ['partie', 'partie', 'avant']);
  assert.deepEqual(l[0].pieces.map(p => p.rel).sort(), ['JEU1', 'JEU1-B']);
  mettre(autre, 'garde');
  c.remettre(r, 'ten', 'jeu', l[1].id); assert.equal(voir(a), 'v1!'); assert.equal(voir(neuf), 'n');
  c.remettre(r, 'ten', 'jeu', l[2].id); assert.equal(voir(a), 'v0'); assert.equal(voir(neuf), null);
  const retours = c.liste('ten', 'jeu').filter(x => x.genre === 'retour');
  c.remettre(r, 'ten', 'jeu', retours.at(-1).id); assert.equal(voir(a), 'v2!!'); assert.equal(voir(autre), 'garde');
  assert.deepEqual(fs.readdirSync(r).sort(), ['JEU1', 'JEU1-B', 'JEU2']);
  for (let i = 0; i < 14; i++) jouer(() => mettre(a, 'z'.repeat(i + 5)));
  assert.equal(c.liste('ten', 'jeu').length, 10); assert.equal(c.liste('bob', 'jeu').length, 0);
  assert.throws(() => c.remettre(r, 'ten', 'jeu', '../x'));
});
test('copies : éléments reconnus pour chaque émulateur', () => {
  const d = tmp();
  for (const f of ['title/00040000/aa/data/1', 'title/00040000/aa/content/x', 'title/00040000/bb/data.borne-bob/1', 'extdata/00000000/01/x']) mettre(path.join(d, '3ds', f), '');
  assert.deepEqual(C.elements('azahar', path.join(d, '3ds')), ['title/00040000/aa/data', 'extdata/00000000/01']);
  mettre(path.join(d, 'nx/0/user/0100/s'), ''); assert.deepEqual(C.elements('eden', path.join(d, 'nx')), ['0/user/0100']);
  mettre(path.join(d, 'ra/Nestopia/a.srm'), ''); assert.deepEqual(C.elements('retroarch', path.join(d, 'ra')), ['Nestopia/a.srm']);
});
test('image : une copie de la configuration, l\'original intact', () => {
  const d = tmp(), exe = path.join(d, 'rpcs3.exe'), cfg = 'Core:\n  Frame limit: x\nVideo:\n  Resolution: 1280x720\n  Aspect ratio: 16:9\n  Frame limit: Auto\n  Vulkan:\n    Resolution Scale: 7\nAudio:\n  A: 1\n';
  mettre(path.join(d, 'config', 'config.yml'), cfg);
  const a = I.appliquer({ id: 'rpcs3', exe }, { serie: 'BLES00599' }, { resolution: '200', fluidite: '60', format: 'pirate: 1' }, d);
  assert.equal(a[0], '--config');
  assert.equal(voir(a[1]), cfg.replace('Video:\n', 'Video:\n  Resolution Scale: 200\n').replace('limit: Auto', 'limit: 60'));
  assert.equal(voir(path.join(d, 'config', 'config.yml')), cfg);
  assert.deepEqual(I.appliquer({ id: 'rpcs3', exe }, {}, {}, d), []);
  const p = I.appliquer({ id: 'pcsx2', exe }, {}, { resolution: '3', format: '16:9' }, d, d);
  assert.equal(voir(p[1]).trim(), '[EmuCore/GS]\nAspectRatio=16:9\nupscale_multiplier=3\n[EmuCore]\nSaveStateOnShutdown=true\n[UI]\nConfirmShutdown=false');
  // Les réglages déjà faits dans PCSX2 pour ce jeu sont repris ; sans pouvoir le reconnaître, on n'y touche pas.
  const iso = path.join(d, 'g.iso'); mettre(iso, 'x'.repeat(5000) + 'BOOT2 = cdrom0:\\SLES_123.45;1'); mettre(path.join(d, 'PCSX2', 'gamesettings', 'SLES-12345_ABCD1234.ini'), '[EmuCore/GS]\nupscale_multiplier=5\n');
  assert.match(voir(I.appliquer({ id: 'pcsx2', exe }, { id: iso }, {}, d, d)[1]), /upscale_multiplier=5/);
  assert.deepEqual(I.appliquer({ id: 'pcsx2', exe }, { id: exe }, {}, d, d), []);
  const az = { id: 'azahar', exe: path.join(d, 'az', 'azahar.exe') }, ini = path.join(d, 'az', 'user', 'config', 'custom', '0004.ini');
  mettre(ini, '[Audio]\nx=1\n');
  I.appliquer(az, { idTitre: '0004' }, { resolution: '4' }, d); assert.match(voir(ini), /\[Audio\]\nx=1\n\[Renderer\]\nresolution_factor=4\nresolution_factor\\use_global=false/);
  I.appliquer(az, { idTitre: '0004' }, {}, d); assert.match(voir(ini), /use_global=true/); assert.match(voir(ini), /x=1/);
});
test('explorateur : dossiers, et seulement les fichiers utiles', () => {
  const d = tmp(); mettre(path.join(d, 'b.iso'), ''); mettre(path.join(d, 'c.txt'), ''); mettre(path.join(d, 'D', 'x'), '');
  const r = explorer(d, ['iso'], []);
  assert.deepEqual([r.dossiers.map(x => x.nom), r.fichiers.map(x => x.nom), r.parent], [['D'], ['b.iso'], path.dirname(d)]);
  assert.ok(explorer(path.join(d, 'absent'), [], []).erreur); assert.equal(explorer(null, [], []).chemin, null);
});
test('fond : illustration, sinon écran-titre ; une source en panne ne bloque pas', async () => {
  const { fond } = require('../src/jaquettes'), d = tmp(), jeu = { id: '/x/Phare Perdu.iso', titre: 'Phare Perdu', systeme: 'ps2' };
  const png = Buffer.from('89504e470d0a1a0a', 'hex'), jpg = Buffer.from('ffd8ffe0', 'hex'), rep = (o, b) => ({ ok: true, status: 200, json: async () => o, arrayBuffer: async () => b });
  const site = steam => async u => {
    if (u.includes('storesearch')) return steam(); if (u.includes('steamstatic')) return rep(null, jpg);
    if (u.endsWith('/master')) return rep({ tree: [{ path: 'Named_Titles', sha: 't' }] }); if (u.endsWith('/t')) return rep({ tree: [{ path: 'Phare Perdu (Europe).png' }] });
    return rep(null, png);
  };
  assert.equal((await fond(jeu, d, site(() => rep({ items: [{ id: 5, name: 'Autre jeu' }, { id: 7, name: 'Phare Perdu' }] })))).grande, true);
  assert.equal((await fond(jeu, d, site(() => rep({ items: [{ id: 5, name: 'Autre jeu' }] })))).ext, 'png');
  assert.equal((await fond(jeu, d, site(() => { throw new Error('panne'); }))).ext, 'png');
});

test('Azahar : les réglages généraux reviennent après la partie', () => {
  const fs = require('node:fs'), path = require('node:path'), im = require('../src/image');
  const d = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'az-')), qt = path.join(d, 'user', 'config', 'qt-config.ini');
  fs.mkdirSync(path.dirname(qt), { recursive: true });
  const avant = '[Core]\r\na=1\r\n\r\n[Renderer]\r\nresolution_factor\\default=false\r\nresolution_factor=3\r\nuse_vsync\\default=true\r\nuse_vsync=true\r\n';
  const jouer = (r, apres) => { fs.writeFileSync(qt, avant); im.appliquer({ id: 'azahar', exe: path.join(d, 'azahar.exe') }, { idTitre: 'ABC' }, r, d); fs.writeFileSync(qt, apres); im.rendre(d); return fs.readFileSync(qt, 'utf8'); };
  const pollue = avant.replace('factor=3', 'factor=4').replace('vsync\\default=true', 'vsync\\default=false').replace('vsync=true', 'vsync=false');
  const r = { resolution: '4', fluidite: 'false' };
  assert.equal(jouer(r, pollue), avant);
  assert.equal(jouer(r, avant.replace('factor=3', 'factor=2')), avant.replace('factor=3', 'factor=2')); // changé par la personne
  assert.equal(jouer({}, pollue), pollue);
  fs.writeFileSync(qt, avant); im.appliquer({ id: 'azahar', exe: path.join(d, 'azahar.exe') }, { idTitre: 'ABC' }, r, d); fs.writeFileSync(qt, pollue);
  im.appliquer({ id: 'pcsx2', exe: 'x' }, {}, {}, d, d); // après une coupure, au lancement suivant
  assert.equal(fs.readFileSync(qt, 'utf8'), avant);
  assert.ok(!fs.existsSync(path.join(d, 'azahar-avant.json')));
  // Raccourcis de mise en veille : posés le temps de la partie, puis rendus.
  const S = 'Shortcuts\\Main%20Window\\Quick%20Save\\KeySeq', ui = `${avant}\r\n[UI]\r\n${S}\\default=false\r\n${S}=F5\r\n`;
  fs.writeFileSync(qt, ui); im.appliquer({ id: 'azahar', exe: path.join(d, 'azahar.exe') }, {}, {}, d);
  assert.ok(fs.readFileSync(qt, 'utf8').includes(`${S}=Ctrl+Shift+F9`)); im.rendre(d);
  const apres = fs.readFileSync(qt, 'utf8'); assert.ok(apres.includes(`${S}=F5`)); assert.match(apres, /Quick%20Load\\KeySeq\\default=true/);
  im.appliquer({ id: 'azahar', exe: path.join(d, 'azahar.exe') }, {}, {}, d); im.rendre(d); assert.equal(fs.readFileSync(qt, 'utf8'), apres); // et encore à la partie suivante
});

test('PS3 : les réglages officiels du jeu sont gardés quand Borne ajoute les siens', () => {
  const J = require('../ui/reglagesjeu'), d = tmp(), exe = path.join(d, 'rpcs3.exe'), c = path.join(d, 'config');
  const mettre = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
  const cfg = 'Core:\n  SPU Decoder: Recompiler (LLVM)\n  Libraries Control:\n    - a.sprx:hle\n    - b.sprx:lle\n  PPU Threads: 2\nVideo:\n  Read Color Buffers: false\n  Resolution Scale: 100\n  Anisotropic Filter Override: 0\n  Vulkan:\n    Adapter: RTX\n    Asynchronous Texture Streaming: false\nAudio:\n  Volume: 100\n';
  mettre(path.join(c, 'config.yml'), cfg);
  const lancer = (serie, siens, conseils = true) => fs.readFileSync(I.appliquer({ id: 'rpcs3', exe }, { serie }, J.pour('rpcs3', siens, conseils), d)[1], 'utf8');
  const officiel = 'Video:\n  Vulkan:\n    Asynchronous Texture Streaming: true\n  Read Color Buffers: true\n  Anisotropic Filter Override: 0\nCore:\n  SPU Decoder: Recompiler (ASMJIT)\n  Libraries Control:\n    - c.sprx:lle';
  mettre(path.join(c, 'GuiConfigs', 'config_database.dat'), JSON.stringify({ return_code: 0, games: { BLES01178: { config: officiel } } }));
  const attendu = cfg.replace('(LLVM)', '(ASMJIT)').replace('    - a.sprx:hle\n    - b.sprx:lle', '    - c.sprx:lle').replace('Buffers: false', 'Buffers: true').replace('Streaming: false', 'Streaming: true').replace('Scale: 100', 'Scale: 200');
  assert.equal(lancer('BLES01178'), attendu);
  // Un filtrage choisi pour ce jeu passe quand même.
  assert.match(lancer('BLES01178', { filtrage: '16' }), /Filter Override: 16/);
  // Jeu absent de la liste, puis réglage du jeu fait par la personne : la liste ne sert pas.
  assert.equal(lancer('BLES00001'), cfg.replace('Scale: 100', 'Scale: 200').replace('Override: 0', 'Override: 16'));
  mettre(path.join(c, 'custom_configs', 'config_BLES01178.yml'), cfg);
  assert.match(lancer('BLES01178'), /Read Color Buffers: false/);
  mettre(path.join(c, 'GuiConfigs', 'config_database.dat'), 'abîmé'); assert.match(lancer('BLES00002'), /Scale: 200/);
});

test('petite configuration : la vitesse passe avant les réglages conseillés, pas avant un choix fait pour le jeu', () => {
  const J = require('../ui/reglagesjeu'), d = tmp(), exe = path.join(d, 'rpcs3.exe');
  assert.deepEqual([['auto', 8], ['auto', 12], ['petit', 20], ['normal', 4], [undefined, 4]].map(a => J.petit(...a)), [true, false, true, false, true]);
  for (const [m, r] of Object.entries({ rpcs3: J.pour('rpcs3', {}, true, true) })) assert.equal(Object.keys(J.valides(m, r)).length, 2);
  assert.deepEqual(J.pour('pcsx2', { resolution: '2' }, true, true), { resolution: '2' });
  const image = 'Video:\n  Multithreaded RSX: true\n  Resolution Scale: 150\n  Anisotropic Filter Override: 16\n', c = path.join(d, 'config');
  fs.mkdirSync(path.join(c, 'custom_configs'), { recursive: true });
  fs.writeFileSync(path.join(c, 'custom_configs', 'config_BLUS30127.yml'), image); fs.writeFileSync(path.join(c, 'config.yml'), image);
  const lancer = (serie, r, leger) => { const a = I.appliquer({ id: 'rpcs3', exe }, { serie }, r, d, d, leger); return a.length ? fs.readFileSync(a[1], 'utf8') : null; };
  const petit = 'Video:\n  Multithreaded RSX: false\n  Resolution Scale: 100\n  Anisotropic Filter Override: 0\n';
  assert.equal(lancer('BLES00001', J.pour('rpcs3', {}, true, true), true), petit);
  assert.equal(lancer('BLES00001', {}, true), image.replace('RSX: true', 'RSX: false'));
  assert.match(lancer('BLES00001', J.pour('rpcs3', { resolution: '150' }, true, true), true), /Resolution Scale: 150/);
  // Le réglage du jeu fait par la personne garde ses valeurs, sauf l'image si elle choisit « Petit PC ».
  assert.equal(lancer('BLUS30127', {}, true), null);
  assert.equal(lancer('BLUS30127', J.pour('rpcs3', {}, true, true), true), petit.replace('RSX: false', 'RSX: true'));
  for (const [s, l] of [['BLES00001', false], [undefined, true]]) assert.equal(lancer(s, {}, l), null);
  fs.writeFileSync(path.join(c, 'config.yml'), image.replace('true', 'false')); assert.equal(lancer('BLES00001', {}, true), null);
});
