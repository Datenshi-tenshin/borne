const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const P = require('../src/profils');

const mettre = (f, c) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); };
const voir = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const restes = d => fs.readdirSync(d, { recursive: true }).filter(f => f.endsWith('.borne-principal'));
function decor() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'profils-')), zero = '0'.repeat(32);
  const az = path.join(d, 'azahar'), titres = path.join(az, 'user', 'sdmc', 'Nintendo 3DS', zero, zero, 'title', '00040000');
  mettre(path.join(titres, 'aaa', 'data', 'main'), 'ten'); mettre(path.join(titres, 'aaa', 'content', 'x'), 'maj');
  mettre(path.join(d, 'doc', 'PCSX2', 'memcards', 'Mcd001.ps2'), 'ten');
  mettre(path.join(d, 'doc', 'PCSX2', 'inis', 'PCSX2.ini'), '[UI]\nA = 1\n[Folders]\nMemoryCards = memcards\nSavestates = sstates\n[Autre]\n');
  const temoin = path.join(d, 'temoin.json');
  return { d, temoin, titres, az: path.join(az, 'azahar.exe'), pc: path.join(d, 'pcsx2', 'pcsx2-qt.exe'), carte: path.join(d, 'doc', 'PCSX2', 'memcards', 'Mcd001.ps2'), e: P.creer(temoin, path.join(d, 'doc')) };
}
test('PS2 : chacun sa carte mémoire, celle d\'origine revient toujours', () => {
  const x = decor();
  x.e.prendre('pcsx2', x.pc, 'bob');
  assert.equal(voir(x.carte), null);
  mettre(x.carte, 'bob'); mettre(path.join(x.d, 'doc', 'PCSX2', 'sstates', 's'), 'bob');
  x.e.rendre();
  assert.equal(voir(x.carte), 'ten');
  assert.ok(!fs.existsSync(path.join(x.d, 'doc', 'PCSX2', 'sstates')));
  x.e.prendre('pcsx2', x.pc, 'lea'); assert.equal(voir(x.carte), null);
  x.e.prendre('pcsx2', x.pc, 'bob'); assert.equal(voir(x.carte), 'bob');
  x.e.rendre(); x.e.rendre();
  assert.equal(voir(x.carte), 'ten'); assert.deepEqual(restes(x.d), []); assert.ok(!x.e.occupe());
});
test('3DS : jeu commencé par un autre profil, mises à jour partagées', () => {
  const x = decor(), s = t => path.join(x.titres, t, 'data', 'main');
  x.e.prendre('azahar', x.az, 'bob');
  assert.equal(voir(s('aaa')), null); assert.equal(voir(path.join(x.titres, 'aaa', 'content', 'x')), 'maj');
  mettre(s('aaa'), 'bob'); mettre(s('neuf'), 'bob');
  x.e.rendre();
  assert.equal(voir(s('aaa')), 'ten'); assert.equal(voir(s('neuf')), null);
  x.e.prendre('azahar', x.az, 'bob');
  assert.equal(voir(s('aaa')), 'bob'); assert.equal(voir(s('neuf')), 'bob');
  x.e.rendre(); assert.deepEqual(restes(x.d), []);
});
test('coupure à n\'importe quel moment : rien ne se perd ni ne se mélange', () => {
  for (const phase of ['prendre', 'rendre']) for (let n = 1; n < 30; n++) {
    const x = decor(), s = path.join(x.titres, 'aaa', 'data', 'main'), neuf = path.join(x.titres, 'neuf', 'data', 'main');
    x.e.prendre('azahar', x.az, 'bob'); mettre(s, 'bob'); mettre(neuf, 'bob');
    if (phase === 'prendre') x.e.rendre();
    // La n-ième écriture échoue, et toutes les suivantes : comme une coupure de courant.
    const vrais = {}; let i = 0;
    for (const f of ['renameSync', 'mkdirSync', 'rmdirSync', 'rmSync', 'writeFileSync']) { vrais[f] = fs[f]; fs[f] = (...a) => { if (++i >= n) throw new Error('coupure'); return vrais[f](...a); }; }
    let coupe = false;
    try { phase === 'prendre' ? x.e.prendre('azahar', x.az, 'bob') : x.e.rendre(); } catch { coupe = true; }
    Object.assign(fs, vrais);
    x.e.rendre();
    assert.equal(voir(s), 'ten', `${phase} ${n}`); assert.equal(voir(neuf), null, `${phase} ${n}`); assert.deepEqual(restes(x.d), []);
    x.e.prendre('azahar', x.az, 'bob');
    assert.equal(voir(s), 'bob', `${phase} ${n}`); assert.equal(voir(neuf), 'bob', `${phase} ${n}`);
    x.e.rendre();
    if (!coupe) break;
    assert.ok(n < 29);
  }
});
test('PS3 : un utilisateur RPCS3 par profil, jamais celui d\'origine', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ps3-')), exe = path.join(d, 'rpcs3.exe'), home = path.join(d, 'dev_hdd0', 'home');
  mettre(path.join(home, '00000001', 'localusername'), 'User');
  const connus = {};
  connus.bob = P.utilisateurPS3(exe, { id: 'bob', nom: 'Éloïse B.' }, connus);
  connus.lea = P.utilisateurPS3(exe, { id: 'lea', nom: '' }, connus);
  assert.deepEqual(connus, { bob: '00000002', lea: '00000003' });
  assert.equal(voir(path.join(home, '00000002', 'localusername')), 'EloiseB');
  assert.equal(P.utilisateurPS3(exe, { id: 'bob' }, connus), '00000002');
});
