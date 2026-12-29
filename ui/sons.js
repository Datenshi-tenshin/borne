// Sons des menus et musique d'accueil, fabriqués sur place : aucun fichier, rien d'emprunté.
const Sons = (() => {
  let ctx = null, sortieMusique = null, source = null, boucle = null, veille = 0, voulue = 0;
  const reveiller = () => {
    ctx ||= new AudioContext({ latencyHint: 'interactive' });
    clearTimeout(veille);
    if (ctx.state === 'suspended') ctx.resume();
    // Sans son ni musique, le moteur audio s'endort.
    if (!source) veille = setTimeout(() => { if (!source) ctx.suspend(); }, 3000);
    return ctx;
  };
  // [fréquence, départ, durée, force, fréquence d'arrivée]
  const NOTES = {
    bouge: [[1150, 0, .05, .035, 900]],
    valide: [[660, 0, .1, .06], [990, .055, .16, .06]],
    retour: [[620, 0, .08, .05], [415, .05, .14, .05]],
    avis: [[784, 0, .16, .045], [1175, .07, .26, .04]],
    lance: [[262, 0, .9, .07], [392, .09, .9, .06], [523, .18, .9, .06], [784, .27, 1.1, .05]],
  };
  function jouer(nom) {
    const c = reveiller();
    for (const [f, debut, duree, force, fin] of NOTES[nom]) {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + debut;
      o.type = nom === 'lance' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, t); if (fin) o.frequency.exponentialRampToValueAtTime(fin, t + duree);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(force, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + duree);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + duree + .02);
    }
  }

  // Une nappe calme de 48 secondes, calculée une fois puis répétée sans couture : presque rien pour le processeur.
  const CADENCE = 24000, TOUR = 48, QUEUE = 7;
  const ACCORDS = [[73.42, 146.83, 220, 277.18, 329.63], [61.74, 123.47, 185, 220, 293.66], [49, 98, 146.83, 246.94, 369.99], [55, 110, 164.81, 246.94, 277.18]];
  const PERLES = [[2, 739.99], [5.5, 587.33], [9, 880], [14.5, 659.26], [18, 587.33], [22.5, 987.77], [27, 739.99], [30.5, 587.33], [34, 440], [38.5, 659.26], [42, 554.37], [45, 880]];
  async function composer() {
    const o = new OfflineAudioContext(2, (TOUR + QUEUE) * CADENCE, CADENCE);
    const filtre = o.createBiquadFilter(); filtre.type = 'lowpass'; filtre.frequency.value = 900; filtre.connect(o.destination);
    const note = (type, f, debut, attaque, duree, force, vers, cote) => {
      const s = o.createOscillator(), g = o.createGain(), p = o.createStereoPanner();
      s.type = type; s.frequency.value = f; p.pan.value = cote;
      g.gain.setValueAtTime(0, debut); g.gain.linearRampToValueAtTime(force, debut + attaque); g.gain.setTargetAtTime(0, debut + duree, 1.1);
      s.connect(g).connect(p).connect(vers); s.start(debut); s.stop(Math.min(debut + duree + 6.5, TOUR + QUEUE));
    };
    ACCORDS.forEach((accord, i) => accord.forEach((f, k) => { for (const d of [-1, 1]) note(k > 2 ? 'sine' : 'triangle', f * (1 + d * .0018), i * 12, 4, 11, k ? .035 : .05, filtre, d * (.2 + k * .14)); }));
    PERLES.forEach(([t, f], i) => [[0, .03], [.42, .014], [.84, .007]].forEach(([retard, force], k) => note('sine', f, t + retard, .02, .1, force, o.destination, (i % 2 ? 1 : -1) * (k % 2 ? -.6 : .5))));
    const rendu = await o.startRendering(), b = new AudioBuffer({ numberOfChannels: 2, length: TOUR * CADENCE, sampleRate: CADENCE });
    // La fin déborde sur le début : la reprise ne s'entend pas.
    for (let v = 0; v < 2; v++) { const de = rendu.getChannelData(v), a = b.getChannelData(v); a.set(de.subarray(0, a.length)); for (let i = a.length; i < de.length; i++) a[i - a.length] += de[i]; }
    return b;
  }
  // force : 0 pour arrêter en douceur.
  async function musique(force) {
    if (force === voulue) return;
    voulue = force;
    if (!force) {
      if (!source) return;
      const s = source; source = null;
      sortieMusique.gain.cancelScheduledValues(ctx.currentTime); sortieMusique.gain.setTargetAtTime(0, ctx.currentTime, .25);
      setTimeout(() => { s.stop(); if (ctx && !source) reveiller(); }, 1300);
      return;
    }
    boucle ||= composer();
    const b = await boucle;
    if (!voulue) return;
    const c = reveiller();
    if (!source) {
      clearTimeout(veille);
      source = c.createBufferSource(); source.buffer = b; source.loop = true;
      sortieMusique = c.createGain(); sortieMusique.gain.value = 0;
      source.connect(sortieMusique).connect(c.destination); source.start();
    }
    sortieMusique.gain.setTargetAtTime(voulue, c.currentTime, .9);
  }
  return { jouer, musique, composer };
})();
