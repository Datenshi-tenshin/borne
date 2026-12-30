// Aperçu dans un simple navigateur : mêmes écrans, jeux fictifs, rien n'est lancé.
if (!window.borne) {
  const S = [['ps3', 'PlayStation 3', 350, 'RPCS3'], ['ps2', 'PlayStation 2', 236, 'PCSX2'], ['ps1', 'PlayStation', 222, 'DuckStation'], ['snes', 'Super Nintendo', 268, 'RetroArch'], ['gba', 'Game Boy Advance', 246, 'RetroArch'], ['dreamcast', 'Dreamcast', 22, 'RetroArch'], ['wiiu', 'Wii U', 196, null]];
  const J = { ps3: ['Cendres du Nord', 'Orbite Morte', 'Rallye Tempête'], ps2: ['Le Phare Perdu', 'Circuit Mirage', 'Les Toits de Vermeil'], ps1: ['Sables de Kheris', 'Station Boréale'], snes: ['Petit Dragon', 'Val des Lanternes', 'Turbo Falaise'], gba: ['Poche Royale', 'Îles Cobalt'], dreamcast: ['Soleil Orange', 'Neon Docks'], wiiu: ['Archipel'] };
  const etat = {
    jeux: Object.entries(J).flatMap(([s, l]) => l.map(t => ({ id: `${s}/${t}`, titre: t, systeme: s, image: null }))).sort((a, b) => a.titre.localeCompare(b.titre, 'fr')),
    systemes: S.map(([id, nom, teinte, m]) => ({ id, nom, teinte, pret: m && { nom: m }, note: null, conseil: { id: 'cemu', nom: m || 'Cemu', site: '' } })),
    dossierJeux: 'Documents\\Borne\\Jeux', sources: [], pleinEcran: false, performances: 'auto', leger: false,
  };
  const j = (id, h, s) => [id, { dernier: Date.now() - h * 36e5, secondes: s }];
  const depart = { actif: 'a', liste: [
    { id: 'a', nom: 'Joueur 1', avatar: 4, favoris: ['ps3/Cendres du Nord', 'snes/Petit Dragon'], dossiers: [{ id: 'd1', nom: 'À deux', jeux: ['ps3/Rallye Tempête', 'snes/Turbo Falaise', 'ps2/Circuit Mirage'] }], joues: Object.fromEntries([j('ps2/Le Phare Perdu', 3, 15200), j('ps3/Orbite Morte', 27, 8400), j('dreamcast/Soleil Orange', 51, 3100), j('snes/Val des Lanternes', 90, 22300)]) },
    { id: 'b', nom: 'Invité', avatar: 1, favoris: [], dossiers: [], joues: {} }] };
  const evts = {}, avis = async () => ({ demo: true });
  window.borne = {
    demo: true, etat: async () => ({ ...etat, profils: depart }), analyser: async () => etat, profils: async () => {},
    lancer: async id => { const s = etat.systemes.find(x => id.startsWith(x.id + '/')); return s.pret ? { ok: true, moteur: s.pret.nom } : { moteurManquant: s.id }; },
    arreter: async () => evts.fin({ secondes: 0 }), reprendre: async () => evts.fin({ secondes: 0 }),
    pause: async () => ({ gele: true, secondes: 2520, trophees: { compte: { platine: 0, or: 1, argent: 1, bronze: 1 }, liste: [['or', 'Gardien du phare', 'Terminer le chapitre 3', 1], ['argent', 'Marée haute', 'Traverser la baie sans escale', 1], ['bronze', 'Premier pas', 'Commencer le voyage', 1], ['platine', 'Toutes les lumières', 'Obtenir tous les trophées', 0]].map(([rang, nom, detail, o]) => ({ rang, nom, detail, obtenu: !!o })) } }),
    chercherJaquettes: avis, imageJeu: avis, choisirPhoto: avis, lirePhoto: avis, bluetooth: avis, etatManettes: async () => [], reglerManettes: avis, ouvrirEmulateur: avis, ouvrirMoteurs: avis, performances: async v => ({ performances: v, leger: v === 'petit' }), choisirFond: avis, copies: async () => [], reprises: async () => ({}), versions: async () => ({}), batterieXbox: async () => null, veille: avis, remettre: avis, explorer: avis, fondJeu: avis, demarrage: async () => null, maj: avis, installerMaj: avis, captures: async () => [], enregistrerCapture: avis, ouvrirCaptures: avis, volume: avis, eteindre: avis, auDessus: async () => {}, devant: async () => {}, derriere: async () => {}, pleinEcran: async v => { etat.pleinEcran = v; },
    ouvrirJeux: avis, montrer: avis, ajouterJeux: avis, retirerSource: avis, choisirMoteur: avis, effacerNavigation: avis, ouvrirSite: avis, quitter: avis,
    sur: (c, f) => { evts[c] = f; },
  };
}
