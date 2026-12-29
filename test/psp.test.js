const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const I = require('../src/image'), P = require('../src/profils'), R = require('../src/reprise'), V = require('../src/versions'), L = require('../ui/lumiere'), S = require('../src/ppsspp');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'psp-'));
const mettre = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
const voir = f => fs.readFileSync(f, 'utf8');

test('PSP : dossiers de PPSSPP, portable ou dans Documents', () => {
  const d = tmp(), exe = path.join(d, 'p', 'PPSSPPWindows64.exe');
  assert.equal(P.racineSauvegardes('ppsspp', exe, d), path.join(d, 'p', 'memstick', 'PSP', 'SAVEDATA'));
  mettre(path.join(d, 'p', 'installed.txt'), ''); assert.equal(P.racineSauvegardes('ppsspp', exe, d), path.join(d, 'PPSSPP', 'PSP', 'SAVEDATA'));
  mettre(path.join(d, 'p', 'installed.txt'), path.join(d, 'autre') + '\r\n'); assert.equal(P.dossiers('ppsspp', exe, d)[1], path.join(d, 'autre', 'PSP', 'PPSSPP_STATE'));
});
test("PSP : réglages d'image posés puis rendus, du fichier général ou de celui du jeu", () => {
  const d = tmp(), exe = path.join(d, 'p', 'x.exe'), sys = path.join(d, 'p', 'memstick', 'PSP', 'SYSTEM'), ini = path.join(sys, 'ppsspp.ini'), iso = path.join(d, 'g.iso'), m = { id: 'ppsspp', exe };
  const avant = '\ufeff[General]\r\nVerticalSync = laisse\r\n\r\n[Graphics]\r\nInternalResolution = 4\r\nAutre = 1\r\n\r\n[Sound]\r\nEnable = True\r\n';
  mettre(ini, avant); mettre(iso, `${'x'.repeat(40000)}ULUS-10160|0123456789ABCDEF|0001|G`);
  assert.equal(S.serie(iso), 'ULUS10160');
  assert.deepEqual(I.appliquer(m, { id: iso }, {}, d, d), []); assert.equal(voir(ini), avant);
  I.appliquer(m, { id: iso }, { resolution: '2', fluidite: 'False' }, d, d);
  assert.match(voir(ini), /\[Graphics\]\r\nVerticalSync = False\r\nInternalResolution = 2\r\n/);
  I.rendre(d); assert.equal(voir(ini), avant);
  I.appliquer(m, { id: iso }, { resolution: '2' }, d, d); mettre(ini, voir(ini).replace('Resolution = 2', 'Resolution = 6')); I.rendre(d);
  assert.match(voir(ini), /Resolution = 6/); // changée par la personne pendant la partie
  mettre(ini, avant); const propre = path.join(sys, 'ULUS10160_ppsspp.ini'); mettre(propre, '[Graphics]\nInternalResolution = 1\n');
  I.appliquer(m, { id: iso }, { resolution: '3' }, d, d); assert.match(voir(propre), /= 3/); assert.equal(voir(ini), avant);
  I.appliquer({ id: 'rpcs3', exe }, {}, {}, d, d); assert.match(voir(propre), /= 1/); // après une coupure
});
test('PSP : mise en veille sans toucher aux états de la personne', () => {
  const d = tmp(), exe = path.join(d, 'x.exe'), etats = path.join(d, 'memstick', 'PSP', 'PPSSPP_STATE'), r = R.creer(path.join(d, 'r'), d), f = path.join(etats, 'ULUS10160_1.03_0.ppst');
  mettre(f, 'à elle'); mettre(f.replace('ppst', 'jpg'), 'image à elle');
  let a = ['--fullscreen', '/g.iso'], s = r.preparer('ppsspp', exe, '/g.iso', 'p', a);
  assert.deepEqual(a, ['--fullscreen', '/g.iso']);
  r.demander(s); mettre(f, 'veille'); mettre(f.replace('ppst', 'jpg'), 'v'); mettre(f.replace('ppst', 'undo.ppst'), 'u');
  assert.equal(r.nouveau(s), f); assert.equal(r.finir(s, { secondes: 5, veille: true }), true);
  assert.deepEqual([voir(f), voir(f.replace('ppst', 'jpg')), fs.readdirSync(etats).length], ['à elle', 'image à elle', 2]);
  s = r.preparer('ppsspp', exe, '/g.iso', 'p', a); assert.equal(a.length, 3); assert.match(a[1], /^--state=/); assert.equal(voir(a[1].slice(8)), 'veille'); assert.equal(a[2], '/g.iso');
  r.demander(s); mettre(f, 'raté'); r.annuler(s); assert.equal(voir(f), 'à elle');
  r.finir(s, { secondes: 90 }); assert.equal(voir(f), 'à elle'); assert.equal(r.trouver('p', '/g.iso'), null);
});
test('versions : seulement une vraie nouveauté, une question par jour, panne sans effet', async () => {
  const g = (...l) => l.map(t => ({ tag_name: t }));
  assert.equal(V.nouvelle('ppsspp', 'v2.0.2-126-ga7f8e7e01d52', g('v2.0.2', 'v1.9')), null);
  assert.equal(V.nouvelle('ppsspp', '2.0.2', g('v2.0.10', 'v2.0.3')), '2.0.10');
  assert.equal(V.nouvelle('ppsspp', '2.0.2', [{ tag_name: 'v2.1', prerelease: true }]), null);
  const px = [{ tag_name: 'v2.9.301', prerelease: true }, { tag_name: 'v2.8.1' }];
  assert.equal(V.nouvelle('pcsx2', '2.9.269', px), '2.9.301'); assert.equal(V.nouvelle('pcsx2', '2.9.280.0', px), null); assert.equal(V.nouvelle('pcsx2', '2.8.1', px), null); assert.equal(V.nouvelle('pcsx2', '2.8.0', px), '2.8.1');
  assert.equal(V.nouvelle('rpcs3', '0.0.44-20783', [{ name: '0.0.44-20990' }]), '0.0.44-20990'); assert.equal(V.nouvelle('rpcs3', '0.0.44-20783', [{ name: '0.0.44-20798' }]), null); assert.equal(V.nouvelle('rpcs3', '0.0.44-20783', [{ name: '0.0.45-20800' }]), '0.0.45-20800');
  assert.equal(V.nouvelle('vita3k', '0.2.1.4820', [{ tag_name: 'continuous', body: 'Vita3K Build: 4900' }]), '4900'); assert.equal(V.nouvelle('vita3k', '0.2.1.4820', [{ body: 'Vita3K Build: 4823' }]), null);
  assert.equal(V.nouvelle('azahar', null, g('2127.1.1')), null);
  const d = tmp(); let n = 0;
  mettre(path.join(d, 'log', 'RPCS3.log'), '\ufeffRPCS3 v0.0.44-20783-127867be Alpha | master'); assert.equal(V.dansJournal('rpcs3', path.join(d, 'rpcs3.exe')), '0.0.44-20783'); const f = async () => { n++; return { ok: true, json: async () => g('v2.0.3') }; };
  assert.deepEqual(await V.verifier({ ppsspp: '2.0.2', eden: '1' }, d, f), { ppsspp: { version: '2.0.2', nouvelle: '2.0.3' } });
  await V.verifier({ ppsspp: '2.0.3' }, d, f); assert.equal(n, 1);
  assert.equal((await V.verifier({ azahar: '1.0' }, d, async () => { throw new Error('panne'); })).azahar.nouvelle, null);
});
test('batterie : DualShock 4 et DualSense, message court ignoré', () => {
  const ds4 = { vendorId: 0x054c, productId: 0x09cc }, ds = { vendorId: 0x054c, productId: 0x0ce6 }, o = (n, i, v) => { const b = new Uint8Array(n); b[i] = v; return b; };
  assert.deepEqual(L.batterie(ds4, 0x11, o(77, 31, 0x07)), { niveau: 75, charge: false });
  assert.deepEqual(L.batterie(ds4, 0x01, o(63, 29, 0x14)), { niveau: 45, charge: true });
  assert.deepEqual(L.batterie(ds4, 0x01, o(63, 29, 0x1b)), { niveau: 100, charge: false });
  assert.equal(L.batterie(ds4, 0x01, new Uint8Array(9)), null);
  assert.deepEqual(L.batterie(ds, 0x31, o(77, 53, 0x13)), { niveau: 35, charge: true });
  assert.equal(L.batterie({ vendorId: 1, productId: 2 }, 1, o(63, 29, 3)), null);
});
test("conseils : seulement s'ils sont activés, et jamais à la place d'un choix", () => {
  const J = require('../ui/reglagesjeu');
  assert.deepEqual(J.pour('pcsx2', undefined, false), {}); assert.deepEqual(J.pour('ppsspp', { resolution: '2' }, true), { resolution: '2' }); assert.deepEqual(J.pour(null, undefined, true), {});
  for (const [m, r] of Object.entries(J.CONSEILS)) assert.deepEqual(J.valides(m, r), r);
  assert.deepEqual(J.valides('pcsx2', J.pour('pcsx2', { resolution: 'emulateur' }, true)), { filtrage: '16' });
  const d = tmp(); assert.match(voir(I.appliquer({ id: 'pcsx2', exe: path.join(d, 'x') }, { id: 'g' }, J.pour('pcsx2', {}, true), d, d)[1]), /MaxAnisotropy=16\nupscale_multiplier=4/);
  mettre(path.join(d, 'config', 'config.yml'), 'Video:\n  Resolution Scale: 100\n  Anisotropic Filter Override: 0\n');
  assert.equal(voir(I.appliquer({ id: 'rpcs3', exe: path.join(d, 'x') }, {}, J.pour('rpcs3', {}, true), d, d)[1]), 'Video:\n  Resolution Scale: 200\n  Anisotropic Filter Override: 16\n');
});
test('volume : borné, lu après chaque réglage, et table COM bien lue', async () => {
  const { volume, guid } = require('../src/volume');
  assert.equal(guid('5CDF2C82-841E-4546-9722-0CF74078229A').toString('hex'), '822cdf5c1e84464597220cf74078229a');
  if (process.platform !== 'linux') return;
  assert.equal(await volume(), null);
  process.env.BORNE_VOLUME = '1';
  assert.deepEqual(await volume(140), { niveau: 100, muet: false }); assert.deepEqual(await volume('muet'), { niveau: 100, muet: true });
  assert.deepEqual(await volume(-5), { niveau: 0, muet: true }); assert.deepEqual(await volume('plus'), { niveau: 0, muet: true });
  delete process.env.BORNE_VOLUME;
});
