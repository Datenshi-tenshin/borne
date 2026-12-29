const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const M = require('../src/maj');
process.versions.electron ?? Object.defineProperty(process.versions, 'electron', { value: '1.0.0' });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const reseau = (annonce, octets) => async url => ({ ok: true, json: async () => annonce, arrayBuffer: async () => octets, url });

test('mise à jour : installée, choisie, puis écartée si elle ne démarre pas', async () => {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'maj-')), 'maj'), octets = Buffer.from('nouvelle version');
  const f = reseau({ version: '99.0.0', sha256: sha(octets), electron: process.versions.electron, notes: ['a'] }, octets);
  const a = await M.verifier(f);
  assert.ok(a.nouvelle && !a.complete);
  await M.installer(a, d, f);
  assert.match(M.choisir(d), /borne-99\.0\.0\.asar$/);
  assert.ok(M.choisir(d));
  assert.equal(M.choisir(d), null); // deux démarrages sans atteindre l'accueil
  assert.equal(M.choisir(d), null);
});
test('mise à jour : fichier abîmé, ancienne version ou autre moteur refusés', async () => {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'maj-')), 'maj'), octets = Buffer.from('x');
  const bon = { version: '99.0.0', sha256: sha(octets), electron: process.versions.electron };
  await assert.rejects(M.installer(bon, d, reseau({}, Buffer.from('y'))));
  assert.equal(M.choisir(d), null);
  await M.installer(bon, d, reseau({}, octets));
  fs.writeFileSync(path.join(d, 'borne-99.0.0.asar'), 'modifié');
  assert.equal(M.choisir(d), null);
  assert.equal((await M.verifier(reseau({ ...bon, version: '0.1.0' }))).nouvelle, false);
  assert.equal((await M.verifier(reseau({ ...bon, electron: '0.0.1' }))).complete, true);
  await assert.rejects(M.verifier(reseau({ ...bon, version: '../../x' })));
  assert.ok(M.comparer('0.10.0', '0.9.9') > 0);
});
