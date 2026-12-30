// Réglages d'image propres à chaque jeu. Sert à l'interface (les choix) et au lancement (les valeurs).
const ReglagesJeu = (() => {
  const x = (n, natif) => [String(n), n === 1 ? `D'origine (${natif})` : `${n} fois plus fine`];
  const CHOIX = {
    rpcs3: {
      resolution: ['Résolution', [['50', 'La plus légère (360p)'], ['75', 'Plus légère (540p)'], ['100', "D'origine (720p)"], ['150', '1080p'], ['200', '1440p'], ['300', '4K']]],
      format: ["Format d'image", [['16:9', '16:9'], ['4:3', '4:3']]],
      fluidite: ['Limite d\'images par seconde', [['Auto', 'Automatique'], ['30', '30'], ['60', '60']]],
      filtrage: ['Netteté des textures', [['0', "D'origine"], ['4', 'Bonne'], ['16', 'Maximale']]],
    },
    pcsx2: {
      resolution: ['Résolution', [x(1, 'PS2'), x(2), x(3), x(4), x(6)]],
      filtrage: ['Netteté des textures', [['0', 'Normale'], ['4', 'Bonne'], ['16', 'Maximale']]],
      format: ["Format d'image", [['Auto 4:3/3:2', 'Automatique'], ['4:3', '4:3'], ['16:9', '16:9'], ['Stretch', "Étiré à l'écran"]]],
      fluidite: ["Synchronisation avec l'écran", [['true', 'Activée, image plus stable'], ['false', 'Désactivée, réponse plus rapide']]],
    },
    azahar: {
      resolution: ['Résolution', [x(1, '3DS'), x(2), x(3), x(4), x(6), x(8)]],
      fluidite: ["Synchronisation avec l'écran", [['true', 'Activée, image plus stable'], ['false', 'Désactivée, réponse plus rapide']]],
    },
    ppsspp: {
      resolution: ['Résolution', [x(1, 'PSP'), x(2), x(3), x(4), x(6), x(8)]],
      fluidite: ["Synchronisation avec l'écran", [['True', 'Activée, image plus stable'], ['False', 'Désactivée, réponse plus rapide']]],
    },
    retroarch: {
      format: ["Format d'image", [['0', '4:3'], ['1', '16:9']]],
      fluidite: ["Synchronisation avec l'écran", [['true', 'Activée, image plus stable'], ['false', 'Désactivée, réponse plus rapide']]],
    },
  };
  // Ne garde que des valeurs connues : elles finissent dans les fichiers des émulateurs.
  const valides = (moteur, r) => Object.fromEntries(Object.entries(CHOIX[moteur] || {}).filter(([k, [, l]]) => l.some(([v]) => v === r?.[k])).map(([k]) => [k, r[k]]));
  // Image plus fine sans perte de vitesse, mesurée avec une bonne carte graphique. Un choix fait pour un jeu passe avant.
  const CONSEILS = { rpcs3: { resolution: '200', filtrage: '16' }, pcsx2: { resolution: '4', filtrage: '16' } };
  // « Petit PC » choisi : l'image PS3 d'origine, sans les réglages conseillés, faits pour une bonne carte graphique.
  const LEGERS = { rpcs3: { resolution: '100', filtrage: '0' } };
  const base = (moteur, conseils, petitPC) => (petitPC ? LEGERS : conseils ? CONSEILS : {})[moteur] || {};
  // Petit processeur, reconnu ou choisi : jusqu'à 8 fils d'exécution (4 cœurs), c'est lui qui limite les jeux PS3, pas l'image.
  const petit = (mode, fils) => mode === 'petit' || (mode !== 'normal' && fils <= 8);
  const pour = (moteur, r, conseils, petitPC) => {
    const c = base(moteur, conseils, petitPC), seuls = Object.keys(c).filter(k => !(r && k in r));
    return { ...c, ...r, ...(seuls.length && { conseilles: seuls }) };
  };
  return { CHOIX, CONSEILS, valides, pour, base, petit };
})();
if (typeof module !== 'undefined') module.exports = ReglagesJeu;
