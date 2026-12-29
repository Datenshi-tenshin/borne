const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const R = require('../src/reprise');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'reprise-'));
const mettre = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
const voir = f => fs.readFileSync(f, 'utf8');

test('PS2 : gardée, reprise, par profil, puis oubliée', () => {
  const d = tmp(), exe = path.join(d, 'e', 'pcsx2-qt.exe'), etats = path.join(d, 'doc', 'PCSX2', 'sstates'), r = R.creer(path.join(d, 'r'), path.join(d, 'doc'));
  const args = () => ['-gamecfg', 'c', '-batch', '--', '/g.iso'];
  mettre(path.join(etats, 'A (1).resume.p2s'), 'ancien');
  let a = args(), s = r.preparer('pcsx2', exe, '/g.iso', 'p1', a);
  assert.deepEqual(a, args());
  assert.equal(r.finir(s, { secondes: 90 }), false);
  s = r.preparer('pcsx2', exe, '/g.iso', 'p1', a);
  mettre(path.join(etats, 'A (1).resume.p2s'), 'nouvel etat');
  assert.equal(r.finir(s, { secondes: 5, veille: true }), true);
  assert.equal(r.liste('p1')['/g.iso'].moteur, 'pcsx2'); assert.deepEqual(r.liste('p2'), {});
  a = args(); s = r.preparer('pcsx2', exe, '/g.iso', 'p1', a);
  assert.equal(a[3], '-statefile'); assert.equal(voir(a[4]), 'nouvel etat'); assert.equal(a[5], '--');
  r.finir(s, { secondes: 20 }); assert.ok(r.trouver('p1', '/g.iso')); // partie trop courte
  r.finir(s, { secondes: 900, plantage: true }); assert.ok(r.trouver('p1', '/g.iso'));
  a = args(); r.preparer('pcsx2', exe, '/g.iso', 'p1', a, true); assert.deepEqual(a, args());
  r.finir(s, { secondes: 900 }); assert.equal(r.trouver('p1', '/g.iso'), null);
  assert.equal(r.preparer('eden', exe, '/g', 'p1', []), null); assert.equal(r.preparer('pcsx2', exe, '/g', null, []), null);
});
test('PS3 : état écrit en deux temps, repris sans le chemin du jeu', () => {
  const d = tmp(), exe = path.join(d, 'rpcs3.exe'), r = R.creer(path.join(d, 'r'), d), f = path.join(d, 'savestates', 'B', 'B_1_0.SAVESTAT.zst');
  let s = r.preparer('rpcs3', exe, '/b.iso', 'p', ['--no-gui', '/b.iso']);
  r.demander(s); mettre(f + '.tmp', 'x'); assert.equal(r.nouveau(s), null);
  fs.renameSync(f + '.tmp', f); assert.equal(r.nouveau(s), f);
  assert.equal(r.finir(s, { secondes: 5 }), false); assert.equal(r.finir(s, { secondes: 5, veille: true }), true);
  const a = ['--no-gui', '/b.iso']; r.preparer('rpcs3', exe, '/b.iso', 'p', a);
  assert.deepEqual([a[0], a[1], voir(a[2]), a.length], ['--no-gui', '--savestate', 'x', 3]);
});
test("3DS : l'emplacement 0 de la personne lui revient toujours", () => {
  const d = tmp(), exe = path.join(d, 'azahar.exe'), sien = path.join(d, 'user', 'states', '0004.00.cst'), r = R.creer(path.join(d, 'r'), d);
  mettre(sien, 'à elle');
  let s = r.preparer('azahar', exe, '/p.cci', 'p', []);
  r.demander(s); mettre(sien, 'veille'); r.finir(s, { secondes: 5, veille: true });
  assert.equal(voir(sien), 'à elle');
  s = r.preparer('azahar', exe, '/p.cci', 'p', []);
  assert.equal(voir(sien), 'veille'); r.retirer(s); assert.equal(voir(sien), 'à elle');
  s = r.preparer('azahar', exe, '/p.cci', 'p', []); r.finir(s, { secondes: 90 }); // jamais rechargée : la partie reste gardée
  assert.equal(voir(sien), 'à elle'); assert.ok(r.trouver('p', '/p.cci'));
  s = r.preparer('azahar', exe, '/p.cci', 'p', []); // coupure de courant ici
  s = r.preparer('azahar', exe, '/p.cci', 'p', [], true); assert.equal(voir(sien), 'à elle');
  r.demander(s); r.annuler(s); assert.equal(voir(sien), 'à elle');
});
