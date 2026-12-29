// Prévient quand un émulateur a une nouvelle version. Rien n'est téléchargé ni installé d'ici.
const fs = require('node:fs');
const path = require('node:path');

const JOUR = 864e5;
const depot = nom => `https://api.github.com/repos/${nom}/releases`;
// Où chaque émulateur annonce ses versions, et comment y lire la sienne.
// « ecart » : certains publient plusieurs fois par jour ; on ne prévient qu'après ce nombre de publications de retard.
const SOURCES = {
  ppsspp: { url: `${depot('hrydgard/ppsspp')}/latest` },
  pcsx2: { url: `${depot('PCSX2/pcsx2')}?per_page=10`, essais: true, ecart: 30 },
  azahar: { url: `${depot('azahar-emu/azahar')}/latest` },
  rpcs3: { url: `${depot(process.platform === 'darwin' ? 'RPCS3/rpcs3-binaries-mac' : 'RPCS3/rpcs3-binaries-win')}/latest`, lire: v => v.name || v.tag_name, ecart: 100 },
  vita3k: { url: `${depot('Vita3K/Vita3K')}/latest`, construction: true, ecart: 50 },
};
// « v2.0.2-126-gabc » : la version, puis le nombre de modifications faites depuis.
function decouper(texte) {
  const m = String(texte || '').match(/(\d+(?:\.\d+)+)(?:[-. ]+(\d+)\b)?/);
  return m && { nombres: m[1].split('.').map(Number), construction: +(m[2] || 0), nom: m[1] };
}
function comparer(a, b) {
  for (let i = 0; i < Math.max(a.nombres.length, b.nombres.length); i++) { const d = (a.nombres[i] || 0) - (b.nombres[i] || 0); if (d) return d; }
  return a.construction - b.construction;
}
// Renvoie la version à proposer, ou null. PCSX2 publie des versions d'essai (2.9.x) à part des stables (2.8.x).
function nouvelle(id, installee, annonces) {
  const s = SOURCES[id], ici = decouper(installee);
  if (!s || !ici || !Array.isArray(annonces)) return null;
  if (s.construction) {
    const build = +(String(installee).match(/\b\d{4,5}\b/)?.[0] || 0), l = +(/Build:?\s*(\d+)/i.exec(annonces[0]?.body || '')?.[1] || 0);
    return build && l - build >= s.ecart ? String(l) : null;
  }
  const essai = s.essais && ici.nombres[1] % 2 === 1;
  const l = annonces.filter(v => !v.draft && (essai || !v.prerelease)).map(v => decouper((s.lire || (x => x.tag_name))(v))).filter(Boolean).sort(comparer);
  const derniere = l.at(-1);
  if (!derniere || comparer(derniere, ici) <= 0) return null;
  const proche = String(derniere.nombres.slice(0, s.essais ? 2 : 3)) === String(ici.nombres.slice(0, s.essais ? 2 : 3));
  const retard = s.essais ? derniere.nombres[2] - ici.nombres[2] : derniere.construction - ici.construction;
  return !(s.ecart && proche && (essai || !s.essais) && retard < s.ecart) ? derniere.nom + (derniere.construction ? `-${derniere.construction}` : '') : null;
}
// Une question par émulateur et par jour, gardée en cache. Une panne ne prévient de rien.
async function verifier(installees, cache, fetch, maintenant = Date.now()) {
  const f = path.join(cache, 'versions.json');
  let notes = {};
  try { notes = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* première fois */ }
  const r = {};
  for (const [id, version] of Object.entries(installees)) {
    if (!SOURCES[id] || !version) continue;
    let n = notes[id];
    if (!(n?.date > maintenant - JOUR)) {
      try {
        const rep = await fetch(SOURCES[id].url, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
        if (rep.ok) n = notes[id] = { date: maintenant, annonces: [await rep.json()].flat().map(({ tag_name, name, draft, prerelease, body }) => ({ tag_name, name, draft, prerelease, body: SOURCES[id].construction ? String(body || '').slice(0, 2000) : undefined })) };
      } catch { /* hors ligne */ }
    }
    r[id] = { version, nouvelle: n ? nouvelle(id, version, n.annonces) : null };
  }
  fs.writeFileSync(f, JSON.stringify(notes));
  return r;
}
// RPCS3 et Azahar n'inscrivent pas leur version dans le programme, seulement au début de leur journal.
function dansJournal(id, exe) {
  const ici = path.dirname(exe), l = { rpcs3: [path.join(ici, 'log', 'RPCS3.log'), path.join(ici, 'RPCS3.log')], azahar: [path.join(ici, 'user', 'log', 'azahar_log.txt'), path.join(process.env.APPDATA || ici, 'Azahar', 'log', 'azahar_log.txt')] }[id] || [];
  for (const f of l) {
    try {
      const h = fs.openSync(f, 'r');
      try { const b = Buffer.alloc(4096), t = b.toString('utf8', 0, fs.readSync(h, b, 0, 4096, 0)), m = t.match(/RPCS3 v(\d+(?:\.\d+)+-\d+)|Azahar Version: (\S+)/); if (m) return m[1] || m[2]; } finally { fs.closeSync(h); }
    } catch { /* jamais ouvert */ }
  }
  return null;
}
module.exports = { decouper, dansJournal, nouvelle, verifier, SOURCES };
