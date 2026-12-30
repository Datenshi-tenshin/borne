(async () => {
const $ = s => document.querySelector(s);
const vue = $('#vue'), couche = $('#couche'), curseur = $('#curseur');
const DDG = 'https://duckduckgo.com/';
const PC = borne.mac ? 'Mac' : 'PC', SYSTEME = borne.mac ? 'macOS' : 'Windows';
let etat = await borne.etat();
// Parties en veille du profil en cours : { jeu: { date, moteur } }.
let reprises = await borne.reprises().catch(() => ({}));
etat.demarrage = await borne.demarrage().catch(() => null);
// Mac seulement : sans cette autorisation, pas d'image du jeu dans le menu pause ni de capture.
etat.capturesPermises = borne.mac ? await borne.autoriserCaptures().catch(() => true) : null;
const D = etat.profils?.liste?.length ? etat.profils : { actif: null, liste: [] };
let ecran = 'accueil', filtre = 'tous', choisi = null, enJeu = null, fenetreActive = true, pile = [], manette = null;

const profil = () => D.liste.find(p => p.id === D.actif);
const jeu = id => etat.jeux.find(j => j.id === id);
const sys = id => etat.systemes.find(s => s.id === id);
// Émulateur qui ouvrira ce jeu : celui de la console, sauf si le jeu a le sien.
const emulateurDe = j => { const s = sys(j.systeme); return s.prets?.find(p => p.cle === j.moteur) || s.pret; };
const sauver = () => borne.profils(D).catch(() => avis("Profil non enregistré", "Impossible d'écrire sur le disque.", ICONES.alerte));
const art = j => j.pochette ? `<span class="pochette"><img src="${esc(j.image)}" alt=""><img src="${esc(j.image)}" alt=""></span>` : j.image ? `<img src="${esc(j.image)}" alt="" ${j.serie ? 'class="entiere"' : ''}>` : paysage(j, sys(j.systeme).teinte);
// Dans une carte, un petit fond serait flou : la jaquette passe avant.
const illustre = j => j.fond && !j.fondPetit ? `<img src="${esc(j.fond)}" alt="">` : art(j);
const jouables = ids => ids.map(jeu).filter(Boolean);

// Notification en haut à gauche, comme sur PlayStation. image : le code d'une icône, ou un jeu pour montrer sa jaquette.
function avis(titre, detail = '', image = ICONES.info) {
  const boite = $('#avis'), e = document.createElement('div');
  const partir = x => { if (x.dataset.part) return; x.dataset.part = 1; setTimeout(() => x.remove(), 320); };
  e.className = 'notif';
  e.innerHTML = `<span class="${image.id ? 'vig-avis' : 'signe'}">${image.id ? art(image) : image}</span><span><b>${esc(titre)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</span>`;
  // La même chose deux fois de suite, ou plus de trois à la fois : les plus anciennes s'en vont.
  const la = [...boite.children].filter(x => !x.dataset.part);
  la.filter((x, i) => x.textContent === e.textContent || i <= la.length - 3).forEach(partir);
  boite.append(e);
  bruit('avis');
  setTimeout(() => partir(e), detail || titre.length > 45 ? 5500 : 4200);
}
const siDemo = r => { if (r?.demo) avis('Indisponible dans cet aperçu', "Disponible dans l'application Windows."); return r?.demo; };

function duree(s) { return !s ? 'Jamais joué' : s < 60 ? "Moins d'une minute" : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`; }
function quand(t) {
  if (!t) return 'Jamais';
  const jours = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return jours <= 0 ? "Aujourd'hui" : jours === 1 ? 'Hier' : jours < 7 ? `Il y a ${jours} jours` : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/* ---------- Animations ---------- */
const reduit = matchMedia('(prefers-reduced-motion: reduce)');
const anime = () => profil()?.animations ?? !reduit.matches;
function animer(e, classe) {
  e.classList.remove('vers-gauche', 'vers-droite', 'arrive', 'part', 'change');
  if (!anime()) return;
  void e.offsetWidth; // relance l'animation si la classe vient d'être retirée
  e.classList.add(classe);
}
// Rien ne bouge pendant une partie : toute la puissance va au jeu.
function rythme() {
  document.documentElement.classList.toggle('calme', !anime());
  document.documentElement.classList.toggle('repos', !!enJeu && !enPause && !borne.demo);
  document.documentElement.classList.toggle('arriere', !fenetreActive);
  // Le fond ne bouge que lorsqu'on le regarde : ni en jeu, ni sous une page web, ni quand Borne est derrière.
  const bouge = anime() && fenetreActive && ecran !== 'web' && (!enJeu || !!borne.demo);
  if (toileFond) toileFond.animer(bouge);
  Sons.musique(profil() && fenetreActive && ecran !== 'web' && !enJeu && !borne.demo ? niveauMusique() * .8 : 0);
  const v = $('#decor .calque:last-child video');
  if (v) { if (bouge) v.play().catch(() => {}); else v.pause(); }
}

/* ---------- Ambiance ---------- */
const bruit = nom => { if (profil()?.sons !== false && !borne.demo) Sons.jouer(nom); };
const MUSIQUES = [[0, 'Coupée'], [.25, 'Douce'], [.5, 'Normale'], [1, 'Forte']];
const niveauMusique = () => profil()?.musique ?? .5;
// Teinte, saturation et couleur des boutons. Sans thème, les menus suivent le jeu ou le fond d'écran.
const THEMES = { ocean: ['Océan', 205], emeraude: ['Émeraude', 155], or: ['Or', 42], rubis: ['Rubis', 350], rose: ['Rose', 322], violet: ['Violet', 268], noir: ['Noir', 222, 0] };
function teinter(auto) {
  const [, t = auto, s = 1] = THEMES[profil()?.theme] || [], r = document.documentElement.style, choisi = !!THEMES[profil()?.theme];
  r.setProperty('--t', t); r.setProperty('--s', s);
  if (choisi) r.setProperty('--oui', s ? `hsl(${t} 75% 42%)` : '#7d8696'); else r.removeProperty('--oui');
  r.setProperty('--accent', choisi && s ? `hsl(${t} 90% 80%)` : 'var(--encre)');
}

/* ---------- Décor et barre ---------- */
let decorCle, toileFond = null, nouvelle = null;
// Un jeu montre toujours son propre fond ; partout ailleurs, c'est le fond d'écran du profil.
function decor(j) {
  const f = j?.fond ? null : profil()?.fond;
  const cle = f ? JSON.stringify(f) : j ? `${j.id}|${j.fond}` : 'neutre';
  const t = f ? f.teinte ?? 222 : j ? sys(j.systeme).teinte : 222;
  teinter(t);
  if (cle === decorCle) return;
  decorCle = cle;
  // Fondu : le nouveau décor recouvre l'ancien, retiré une fois l'animation finie.
  const calque = document.createElement('div');
  calque.className = 'calque';
  // L'ancien fond s'arrête pour de bon avant d'être recouvert.
  toileFond?.animer(false); toileFond = null;
  document.querySelectorAll('#decor video').forEach(v => v.pause());
  if (f?.type === 'anime' && Fonds.SCENES[f.scene]) {
    toileFond = Fonds.lancer(calque, f.scene, f.teinte ?? 222);
  } else if (f?.type === 'video') calque.innerHTML = `<video src="${esc(f.url)}" autoplay loop muted playsinline></video>`;
  else calque.innerHTML = f?.type === 'image' ? `<img src="${esc(f.url)}" alt="">` : j?.fond ? `<img src="${esc(j.fond)}" alt="" ${j.fondPetit ? 'class="petit"' : ''}>` : paysage(j || { titre: 'Borne', systeme: '' }, t, true);
  calque.classList.toggle('fixe', !!f);
  // Fichier disparu ou illisible : le décor habituel revient.
  calque.querySelector('img,video')?.addEventListener('error', () => { if (f && profil()?.fond === f) { delete profil().fond; sauver(); decor(j); avis("Ce fond d'écran n'a pas pu être lu", '', ICONES.alerte); } });
  $('#decor').append(calque);
  rythme();
  setTimeout(() => { while (calque.previousElementSibling) calque.previousElementSibling.remove(); }, 650);
}
function entete() {
  rythme();
  $('#onglets').innerHTML = [['accueil', 'Accueil'], ['biblio', 'Bibliothèque'], ['web', 'Navigateur']].map(([v, n]) => `<button data-a="aller" data-v="${v}" aria-current="${ecran === v}">${n}</button>`).join('');
  $('#o-cherche').innerHTML = ICONES.cherche; $('#o-reglages').innerHTML = ICONES.reglages; $('#o-marche').innerHTML = ICONES.marche;
  $('#o-jeu').hidden = !(enJeu && enPause);
  if (enJeu) $('#o-jeu').innerHTML = `<span class="art">${art(jeu(enJeu))}</span>En pause`;
  $('#o-profil').innerHTML = portrait(profil());
}
const GLYPHES = { xbox: ['A', 'B', 'X', 'Y', '≡', 'LB RB'], sony: ['✕', '○', '□', '△', 'Options', 'L1 R1'], clavier: ['Entrée', 'Échap', 'F', 'Y', 'M', 'Q E'] };
function aide() {
  document.body.classList.toggle('manette', !!manette);
  const g = GLYPHES[manette || 'clavier'];
  const t = pile.length ? [[0, 'Valider'], [1, 'Retour'], ...(pile.at(-1).options.dossier ? [[2, 'Favori'], [4, 'Options']] : [])]
    : ecran === 'web' ? (manette ? [[0, 'Cliquer'], [1, 'Page précédente'], [3, 'Écrire'], [2, 'Adresse'], [4, 'Quitter le navigateur']] : [])
      : ecran === 'reglages' ? [[0, 'Valider'], [1, 'Retour']] : [[0, 'Choisir'], [2, 'Favori'], [3, 'Rechercher'], [4, 'Options'], [5, 'Onglets']];
  $('#aide').innerHTML = t.map(([i, n]) => `<span><b>${g[i]}</b>${n}</span>`).join('') + (ecran === 'web' && !manette ? '<span><b>F10</b>Quitter le navigateur</span>' : '') + (borne.demo && !pile.length ? '<span>Aperçu : jeux fictifs</span>' : '');
}

/* ---------- Écrans ---------- */
function aller(v, f) {
  if (v !== 'web' && ecran === 'web') {
    curseur.hidden = true; page = null;
    // La page web, en disparaissant, emporte le focus : on le rend à l'écran affiché.
    setTimeout(() => { if (!pile.length && ecran !== 'web' && document.activeElement === document.body) (vue.querySelector('[data-depart]') || vue.querySelector('button'))?.focus(); }, 60);
  }
  const rang = ['accueil', 'biblio', 'web', 'reglages'], sens = Math.sign(rang.indexOf(v) - rang.indexOf(ecran));
  ecran = v; if (f) filtre = f;
  dessiner();
  // Le navigateur reste fixe : une page web en mouvement saccade.
  if (sens && v !== 'web') animer(vue, sens > 0 ? 'vers-gauche' : 'vers-droite');
}
function dessiner(garder) {
  const cle = garder && document.activeElement?.dataset.cle;
  document.body.dataset.vue = ecran;
  entete();
  ({ accueil, biblio, web, reglages })[ecran]();
  aide();
  pile.at(-1)?.redessiner?.();
  if (pile.length) return;
  const cible = cle && [...vue.querySelectorAll('[data-cle]')].find(e => e.dataset.cle === cle);
  (cible || vue.querySelector('[data-depart]') || vue.querySelector('button,input') || $('#onglets button')).focus();
}

function vide(titre, texte) {
  return `<div class="vide"><h1>${titre}</h1><p>${texte}</p><div class="boutons"><button class="btn fort" data-a="ajouter" data-depart>Ajouter des jeux</button><button class="btn" data-a="ouvrirJeux">Ouvrir le dossier des jeux</button></div></div>`;
}
// Un jeu rangé dans un dossier ne se voit plus que dans ce dossier, et dans la bibliothèque.
const dossierDe = id => profil()?.dossiers.find(d => d.jeux.includes(id));
// Un jeu n'est que dans un dossier : le premier, si un ancien profil l'avait rangé dans plusieurs.
function jeuxDe(d) {
  const joues = profil().joues, l = jouables(d.jeux).filter(j => dossierDe(j.id) === d);
  if (d.tri === 'nom') return l.sort((a, b) => a.titre.localeCompare(b.titre, 'fr', { numeric: true }));
  return d.tri === 'recent' ? l.sort((a, b) => (joues[b.id]?.dernier || 0) - (joues[a.id]?.dernier || 0)) : l;
}
function accueil() {
  const p = profil(), joues = p?.joues || {};
  const recents = etat.jeux.filter(j => !dossierDe(j.id)).sort((a, b) => (joues[b.id]?.dernier || 0) - (joues[a.id]?.dernier || 0)).slice(0, 10);
  if (!etat.jeux.length) { decor(null); vue.innerHTML = vide('Ajoute ton premier jeu', 'Choisis tes ISO là où elles sont déjà : rien n\'est copié ni déplacé. Borne trouve ensuite le bon émulateur pour chaque console.'); return; }
  if (dossierDe(choisi)) choisi = 'd:' + dossierDe(choisi).id;
  if (!recents.some(j => j.id === choisi) && !p?.dossiers.some(d => 'd:' + d.id === choisi) && !['web', 'biblio', 'nouveau'].includes(choisi)) choisi = recents[0]?.id || 'd:' + p.dossiers[0].id;
  const t = (cle, cls, html, nom) => `<button class="tuile ${cls} ${choisi === cle ? 'choisie' : ''}" data-tuile="${esc(cle)}" data-cle="t:${esc(cle)}" aria-label="${esc(nom)}" ${choisi === cle ? 'data-depart' : ''}>${html}</button>`;
  vue.innerHTML = `<div id="rangee">${t('web', 'icone', ICONES.web, 'Navigateur')}${recents.map(j => t(j.id, '', art(j), j.titre)).join('')}${(p?.dossiers || []).map(d => t('d:' + d.id, '', mosaique(d), 'Dossier ' + d.nom)).join('')}${t('nouveau', 'icone', ICONES.plus, 'Nouveau dossier')}${t('biblio', 'icone', ICONES.biblio, 'Bibliothèque')}</div><section id="fiche"></section>`;
  fiche();
}
// Sortir un jeu de tout dossier, et le mettre dans d s'il est donné.
function ranger(id, d) {
  for (const x of profil().dossiers) x.jeux = x.jeux.filter(j => j !== id);
  if (d) d.jeux.push(id);
}
// Couverture d'un dossier : ses jeux, un symbole ou une image. l : jeux à montrer, quand le dossier n'est pas encore enregistré.
function mosaique(d, l = jeuxDe(d)) {
  if (d.style === 'image' && d.photo) return `<img src="${esc(d.photo)}" alt="">`;
  const teinte = d.teinte == null ? '' : `style="--d:${+d.teinte}"`;
  if (d.style === 'symbole') return `<span class="embleme ${teinte ? 'teinte' : ''}" ${teinte}>${avatar(d.symbole || 0, d.teinte ?? 214)}</span>`;
  return `<span class="mosaique ${teinte ? 'teinte' : ''}" ${teinte}>${[0, 1, 2, 3].map(i => { const j = l[i]; return j ? (j.image ? art(j) : `<span>${art(j)}</span>`) : '<span></span>'; }).join('')}</span>`;
}
function fiche() {
  const j = jeu(choisi), p = profil();
  if (j) {
    decor(j);
    const s = sys(j.systeme), jo = p?.joues[j.id];
    $('#fiche').innerHTML = `<h1>${esc(j.titre)}</h1><dl class="faits">${reprisePrete(j) ? `<div><dt>Partie en veille</dt><dd>${quand(reprisePrete(j).date)}</dd></div>` : ''}<div><dt>Console</dt><dd>${esc(s.nom)}</dd></div><div><dt>Dernière partie</dt><dd>${quand(jo?.dernier)}</dd></div><div><dt>Temps de jeu</dt><dd>${duree(jo?.secondes)}</dd></div><div><dt>Émulateur</dt><dd>${s.pret ? esc(emulateurDe(j).nom) : 'À installer'}</dd></div></dl><div class="boutons"><button class="btn fort" data-a="lancer" data-id="${esc(j.id)}" data-cle="jouer">${ICONES.jouer}${enJeu === j.id || reprisePrete(j) ? 'Reprendre' : jo?.dernier && !Object.values(p.joues).some(x => x.dernier > jo.dernier) ? 'Continuer' : 'Jouer'}</button><button class="btn seul" data-a="options" data-id="${esc(j.id)}" data-cle="opt" aria-label="Options du jeu">${ICONES.points}</button></div>`;
    return;
  }
  const d = p?.dossiers.find(x => 'd:' + x.id === choisi);
  decor(null);
  const [titre, texte, a, b] = d ? [d.nom, jeuxDe(d).length ? `Dossier de ${jeuxDe(d).length} jeu${jeuxDe(d).length > 1 ? 'x' : ''}` : 'Dossier vide', 'dossier', 'Ouvrir'] : {
    web: ['Navigateur', 'Recherche avec DuckDuckGo, sans quitter la console.', 'web', 'Ouvrir'],
    nouveau: ['Nouveau dossier', 'Range tes jeux comme tu veux : par série, par humeur, par joueur.', 'nouveau', 'Créer'],
    biblio: ['Bibliothèque', `${etat.jeux.length} jeux, classés par console.`, 'biblio', 'Ouvrir'] }[choisi];
  $('#fiche').innerHTML = `<h1>${esc(titre)}</h1><p>${esc(texte)}</p>${d && jeuxDe(d).length ? `<div class="apercus">${jeuxDe(d).slice(0, 8).map(j => `<span class="mini">${art(j)}</span>`).join('')}</div>` : ''}<div class="boutons"><button class="btn fort" data-a="tuile" data-cle="jouer">${b}</button>${a === 'dossier' ? `<button class="btn" data-a="optionsDossier" data-id="${esc(d.id)}">${ICONES.points}Modifier</button>` : ''}</div>`;
}

let recherche = '';
function listeFiltree() {
  const p = profil();
  if (filtre === 'favoris') return jouables(p?.favoris || []);
  if (filtre === 'cherche') { const n = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return etat.jeux.filter(j => n(j.titre).includes(n(recherche))); }
  return filtre === 'tous' ? etat.jeux : etat.jeux.filter(j => j.systeme === filtre);
}
const filtres = () => [['tous', 'Tous'], ['favoris', 'Favoris'], ...(filtre === 'cherche' ? [['cherche', `« ${recherche} »`]] : []), ...etat.systemes.filter(s => etat.jeux.some(j => j.systeme === s.id)).map(s => [s.id, s.nom])];
function biblio() {
  if (!etat.jeux.length) { decor(null); vue.innerHTML = vide('La bibliothèque est vide', 'Ajoute des ISO ou des cartouches, console par console.'); return; }
  if (!filtres().some(([f]) => f === filtre)) filtre = 'tous';
  const l = listeFiltree();
  decor(l[0] || null);
  const vides = { favoris: 'Aucun favori pour le moment. Ouvre les options d\'un jeu pour en ajouter.', cherche: 'Aucun jeu ne porte ce nom.' };
  vue.innerHTML = `<div id="filtres">${filtres().map(([f, n]) => `<button data-a="filtre" data-f="${esc(f)}" data-cle="f:${esc(f)}" aria-pressed="${f === filtre}">${esc(n)}</button>`).join('')}</div>
  <div class="tete"><h1>${l.length} jeu${l.length > 1 ? 'x' : ''}</h1><div class="boutons"><button class="btn" data-a="ajouter">Ajouter des jeux</button></div></div>
  <div class="defile"><div class="grille">${l.map((j, i) => `<button class="jeu" data-a="lancer" data-id="${esc(j.id)}" data-cle="j:${esc(j.id)}" ${i ? '' : 'data-depart'}><span class="art">${art(j)}</span><span>${esc(j.titre)}</span></button>`).join('')}</div>${l.length ? '' : `<p>${vides[filtre] || 'Aucun jeu ici.'}</p>`}</div>`;
  $('#filtres [aria-pressed=true]').scrollIntoView({ inline: 'center', block: 'nearest' });
}

const ligne = (a, titre, sous, droite, attrs = '') => `<button class="ligne" data-a="${a}" ${attrs}><span class="txt">${esc(titre)}${sous ? `<small>${esc(sous)}</small>` : ''}</span>${droite || ''}</button>`;
// Une catégorie à gauche, ses options à droite, comme sur PS5.
let rubrique = 'profils';
const bascule = oui => `<span class="bascule ${oui ? 'oui' : ''}"></span>`;
const interrupteur = (a, titre, sous, oui) => ligne(a, titre, sous, bascule(oui), `role="switch" aria-checked="${!!oui}" data-cle="r:${a}"`);
const option = (a, titre, sous, valeur) => ligne(a, titre, sous, valeur ? `<em>${esc(valeur)}</em>` : '', `data-cle="r:${a}"`);
const groupe = (titre, contenu) => contenu ? `<section class="groupe"><h3>${esc(titre)}</h3><div class="bloc">${contenu}</div></section>` : '';
// Réglage dont les boutons sont côte à côte, sur sa ligne.
const rang = (titre, sous, commandes) => `<div class="rang"><span class="txt">${esc(titre)}<small>${esc(sous)}</small></span>${commandes}</div>`;
const segments = (a, titre, sous, choix, actuel) => rang(titre, sous, `<span class="segments" role="group" aria-label="${esc(titre)}">${choix.map(([v, n, vue]) => `<button data-a="${a}" data-v="${esc(v)}" data-cle="${a}:${esc(v)}" aria-pressed="${v === actuel}" ${vue ? `class="couleur" aria-label="${esc(n)}"` : ''}>${vue || esc(n)}</button>`).join('')}</span>`);
// Couper, moins, jauge, plus : la même commande pour le volume et la lumière de la manette.
const reglette = (a, icone, nom) => `<span class="reglette" data-reglette="${a}" role="group" aria-label="${nom}"><button data-a="${a}" data-v="zero" data-cle="${a}:zero" aria-label="Couper ou remettre">${icone}</button><button data-a="${a}" data-v="moins" data-cle="${a}:moins" aria-label="Moins">${ICONES.moins}</button><span class="jauge"><i></i></span><button data-a="${a}" data-v="plus" data-cle="${a}:plus" aria-label="Plus" data-depart>${ICONES.plus}</button><b role="status"></b></span>`;
function montrerReglette(a, niveau, texte, coupe) {
  for (const e of document.querySelectorAll(`[data-reglette=${a}]`)) {
    e.classList.toggle('coupe', !!coupe); e.classList.toggle('aveugle', niveau === null);
    e.querySelector('i').style.transform = `scaleX(${(niveau || 0) / 100})`;
    e.querySelector('b').textContent = texte;
  }
}
const ligneMoteur = x => ligne('moteur', x.nom, x.pret ? x.pret.nom + (versionsMoteurs[x.pret.id]?.nouvelle ? `, version ${versionsMoteurs[x.pret.id].nouvelle} disponible` : '') : x.conseil?.absent ? `${x.conseil.nom} n'existe pas sur Mac` : `Il manque ${x.conseil.nom}${x.conseil.coeur && x.conseil.installe ? `, cœur ${x.conseil.coeur}` : ''}`, `<em class="${x.pret ? 'ok' : ''}">${x.pret ? versionsMoteurs[x.pret.id]?.nouvelle ? 'À mettre à jour' : 'Prêt' : x.conseil?.absent ? 'Indisponible' : 'À installer'}</em>`, `data-id="${x.id}" data-cle="m:${x.id}"`);
const RUBRIQUES = {
  profils: ['Profils', ICONES.personne, () => `${carteProfil(profil())}<div class="boutons"><button class="btn fort" data-a="gererProfil" data-cle="r:gererProfil">${ICONES.personne}Voir le profil</button><button class="btn" data-a="modifierProfil" data-cle="r:modifierProfil">${ICONES.crayon}Modifier</button><button class="btn" data-a="activite" data-cle="r:activite">${ICONES.horloge}Mes parties</button></div>`
    + `<section class="groupe"><h3>Tous les profils</h3><div class="rangee-profils">${D.liste.map(p => `<button data-a="prendreProfil" data-id="${esc(p.id)}" data-cle="p:${esc(p.id)}" aria-pressed="${p.id === D.actif}">${portrait(p)}<span>${esc(p.nom)}</span></button>`).join('')}${D.liste.length < PROFILS_MAX ? `<button data-a="creerProfil" data-cle="p:+"><span class="avatar ajout">${ICONES.plus}</span><span>Ajouter</span></button>` : ''}</div></section>`
    + groupe('Ouverture', segments('ouverture', "À l'ouverture de Borne", 'Quand il y a plusieurs profils', [['qui', 'Demander qui joue'], ['moi', 'Dernier profil']], D.ouverture || 'qui'))],
  jeux: ['Bibliothèque', ICONES.jeux, () => groupe('Tes jeux', option('ajouter', 'Ajouter des jeux', 'ISO ou dossier, laissés à leur place') + option('analyser', 'Analyser à nouveau', 'Retrouver les jeux ajoutés ou retirés', `${etat.jeux.length} jeu${etat.jeux.length > 1 ? 'x' : ''}`) + option('jaquettes', 'Chercher les images et les fonds', 'Collection libretro-thumbnails et boutique Steam'))
    + groupe('Emplacements', option('ouvrirJeux', 'Dossier des jeux', etat.dossierJeux, 'Ouvrir') + etat.sources.map(x => ligne('retirer', x.chemin, '', '<em>Retirer</em>', `data-id="${esc(x.chemin)}" data-cle="s:${esc(x.chemin)}"`)).join(''))],
  emulateurs: ['Émulateurs', ICONES.puce, () => groupe('Prêts à jouer', etat.systemes.filter(x => x.pret).map(ligneMoteur).join('')) + `<section class="groupe"><h3>Comment installer</h3><div class="cases">${Object.entries(GUIDES).map(([id, [nom, consoles]]) => `<button data-a="guide" data-id="${id}" data-cle="g:${id}"><b>${nom}</b><small>${consoles}</small><em class="${estInstalle(id) ? 'ok' : ''}">${estInstalle(id) ? 'Installé' : "Voir les étapes"}</em></button>`).join('')}</div></section>`
    + groupe('Autres consoles', etat.systemes.filter(x => !x.pret).map(ligneMoteur).join(''))],
  ecran: ['Écran et affichage', ICONES.ecran, () => groupe('Apparence', segments('theme', 'Couleur du thème', THEMES[profil()?.theme]?.[0] || 'Automatique', [['', 'Automatique', '<i class="rond auto"></i>'], ...Object.entries(THEMES).map(([k, [n, t]]) => [k, n, `<i class="rond" style="background:${k === 'noir' ? '#14161b' : `hsl(${t} 80% 62%)`}"></i>`])], profil()?.theme || '') + option('fond', "Fond d'écran", 'En dehors des jeux : animé, image ou vidéo', nomFond()) + interrupteur('animations', 'Animations', 'Mouvements des menus et du fond', anime()))
    + groupe('Image des jeux', segments('performances', 'Performances', etat.performances === 'petit' ? `Image PS3 d'origine et processeur soulagé, pour tous les profils de ce ${PC}` : etat.leger ? 'Petit processeur reconnu : les jeux PS3 sont allégés, sans toucher à leur image' : `Rien à alléger. « Petit ${PC} » aide une carte graphique modeste en PS3`, [['auto', 'Automatique'], ['petit', `Petit ${PC}`], ['normal', 'Normal']], etat.performances || 'auto')
      + (etat.performances === 'petit' ? '' : interrupteur('conseils', "Réglages d'image conseillés", 'Jeux PS2 et PS3 plus nets. Demande une bonne carte graphique', !!profil()?.conseils)))
    + groupe('Fenêtre', interrupteur('pleinEcran', 'Plein écran', 'Touche F11 au clavier', etat.pleinEcran))],
  son: ['Son', ICONES.son, () => groupe(`Volume du ${PC}`, rang('Volume général', 'Jeux, menus et autres programmes', reglette('volume', ICONES.son, 'Volume')))
    + groupe('Borne', interrupteur('sons', 'Sons des menus', 'Déplacements, validation et notifications', profil()?.sons !== false) + segments('musique', "Musique d'accueil", "S'arrête en jeu et sur le web", MUSIQUES.map(([v, n]) => [String(v), n]), String(niveauMusique())))],
  manette: ['Manette', ICONES.manette, () => groupe('Connexion', option('bluetooth', 'Connecter une manette en Bluetooth', `Ouvre les réglages Bluetooth de ${SYSTEME}`) + option('manettes', 'Configurer les manettes des émulateurs', 'Vérifier et régler chaque émulateur installé')) + groupe('Lumière et vibrations', rang('Luminosité', 'Barre lumineuse des manettes PlayStation', reglette('luminosite', ICONES.lumiere, 'Luminosité')) + interrupteur('vibrations', 'Vibrations', 'Jeux PS3 et RetroArch, au prochain lancement du jeu', profil()?.vibrations !== false)) + '<p id="l-note"></p>'
    + groupe('Vérification', option('testerManette', 'Tester la manette', 'Boutons, sticks et dérive au repos', charge ? texteBatterie(charge) : ''))],
  captures: ['Captures et navigateur', ICONES.photo, () => groupe('Captures', option('captures', "Captures d'écran", 'Images prises depuis le menu pause') + (etat.capturesPermises === false ? option('permission', 'Autoriser les captures', "macOS demande ton accord pour photographier l'écran") : ''))
    + groupe('Navigateur', option('effacer', 'Effacer les données', 'Cookies, connexions et cache'))],
  systeme: ['Système', ICONES.reglages, () => groupe('Mise à jour', option('maj', nouvelle?.nouvelle ? `Installer la version ${nouvelle.version}` : 'Chercher une mise à jour', nouvelle?.nouvelle ? 'Borne redémarre toute seule' : 'Borne regarde aussi à chaque ouverture', `Version ${etat.version || ''}`) + (nouvelle?.nouvelle && nouvelle.notes.length ? nouvelle.notes.map(n => `<p>${esc(n)}</p>`).join('') : ''))
    + groupe('Démarrage et arrêt', (typeof etat.demarrage === 'boolean' ? interrupteur('demarrage', borne.mac ? "Ouvrir Borne à l'ouverture de session" : 'Ouvrir Borne avec Windows', `Le ${PC} démarre comme une console`, etat.demarrage) : '') + option('quitter', 'Quitter ou éteindre', `Quitter Borne ou éteindre le ${PC}`))],
};
const GROUPES = { profils: 'Toi', jeux: 'Jeux', ecran: 'Console', captures: 'Contenu et système' };
function reglages() {
  decor(null);
  vue.innerHTML = `<div class="tete"><h1>Réglages</h1></div><div class="reglages"><nav class="rubriques" aria-label="Catégories">${Object.entries(RUBRIQUES).map(([k, [nom, icone]]) => `${GROUPES[k] ? `<h3>${GROUPES[k]}</h3>` : ''}<button data-a="rubrique" data-r="${k}" data-cle="c:${k}" ${k === rubrique ? 'aria-current="true" data-depart' : ''}>${icone}<span>${nom}</span></button>`).join('')}</nav><section class="choix"></section></div>`;
  remplirRubrique();
}
function remplirRubrique() {
  const [nom, , contenu] = RUBRIQUES[rubrique];
  vue.querySelector('.choix').innerHTML = `<h2>${nom}</h2>${contenu()}`;
  if (rubrique === 'son') reglerVolume(); else if (rubrique === 'manette') montrerLumiere();
}
function montrerRubrique(b) {
  if (b.dataset.r === rubrique) return;
  rubrique = b.dataset.r;
  for (const x of vue.querySelectorAll('[data-r]')) { x.toggleAttribute('data-depart', x === b); if (x === b) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); }
  remplirRubrique();
  vue.querySelector('.choix').scrollTop = 0;
  animer(vue.querySelector('.choix'), 'change');
}

/* ---------- Navigateur ---------- */
let page = null;
function web() {
  decor(null);
  if (borne.demo) {
    vue.innerHTML = `<div class="vide"><h1>Navigateur</h1><p>Dans l'application, DuckDuckGo s'ouvre ici. Le stick gauche déplace un curseur, le stick droit fait défiler et un clavier à l'écran sert à écrire. Cet aperçu ne peut pas afficher d'autres sites.</p><div class="boutons"><a class="btn fort" href="${DDG}" target="_blank" rel="noopener">Ouvrir DuckDuckGo dans un onglet</a></div></div>`;
    return;
  }
  vue.innerHTML = `<form class="barre"><button type="button" data-a="wRetour" aria-label="Page précédente">${ICONES.retour}</button><button type="button" data-a="wRecharger" aria-label="Recharger">${ICONES.recharger}</button><button type="button" data-a="wMaison" aria-label="Accueil DuckDuckGo">${ICONES.maison}</button><input id="adresse" data-depart aria-label="Adresse ou recherche" placeholder="Rechercher avec DuckDuckGo ou saisir une adresse" spellcheck="false"><button type="button" data-a="wFermer" aria-label="Quitter le navigateur">${ICONES.fermer}</button></form><div id="page"></div>`;
  page = document.createElement('webview');
  page.partition = `persist:navigateur${D.actif && D.actif !== principal() ? `-${D.actif}` : ''}`; // connexions propres au profil
  page.src = DDG;
  page.setAttribute('allowpopups', '');
  const noter = () => { if (document.activeElement?.id !== 'adresse') $('#adresse').value = page.getURL(); };
  page.addEventListener('did-navigate', noter);
  page.addEventListener('did-navigate-in-page', noter);
  page.addEventListener('did-fail-load', e => { if (e.isMainFrame && e.errorCode !== -3) message('Page inaccessible', `Vérifie ta connexion ou l'adresse. (${e.errorDescription})`, [['Réessayer', () => page?.reload()], ['Accueil DuckDuckGo', () => naviguer(DDG)]]); });
  $('#page').append(page);
  $('.barre').onsubmit = e => { e.preventDefault(); naviguer($('#adresse').value); };
  souris.x = innerWidth / 2; souris.y = innerHeight / 2; bougerCurseur();
  curseur.hidden = !manette;
}
function naviguer(t) {
  t = t.trim();
  if (!t) return;
  const url = /^https?:\/\//i.test(t) ? t : /^(localhost|[^\s/]+\.[a-z]{2,})(:\d+)?(\/\S*)?$/i.test(t) ? `https://${t}` : `${DDG}?q=${encodeURIComponent(t)}`;
  page.loadURL(url).catch(() => {});
  page.focus();
}
const souris = { x: 0, y: 0 };
function bougerCurseur() { curseur.style.transform = `translate(${souris.x}px,${souris.y}px)`; }
function dansPage() { const r = page.getBoundingClientRect(); return { x: Math.round(souris.x - r.left), y: Math.round(souris.y - r.top), dedans: souris.y > r.top && souris.y < r.bottom }; }
function cliquer() {
  const p = dansPage();
  if (p.dedans) { page.focus(); for (const type of ['mouseDown', 'mouseUp']) page.sendInputEvent({ type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); }
  else { const e = document.elementFromPoint(souris.x, souris.y)?.closest('button,input'); if (e?.id === 'adresse') saisirAdresse(); else e?.click(); }
}
async function saisirAdresse() { const t = await saisir('Adresse ou recherche', ''); if (t) naviguer(t); }
async function ecrirePage() {
  const t = await saisir('Écrire dans la page', '');
  if (t == null) return;
  page.focus();
  await page.insertText(t);
  for (const type of ['keyDown', 'char', 'keyUp']) page.sendInputEvent({ type, keyCode: type === 'char' ? '\r' : 'Enter' });
}

/* ---------- Panneaux ---------- */
function ouvrir(html, options = {}) {
  const e = document.createElement('div');
  e.className = `voile ${options.classe || ''}`;
  e.innerHTML = html;
  e.retourA = document.activeElement?.dataset?.cle;
  e.options = options;
  e.appelant = document.activeElement;
  e.addEventListener('click', ev => { if (ev.target === e) fermer(); });
  couche.append(e); pile.push(e); curseur.hidden = true; aide();
  (e.querySelector('[data-depart]') || e.querySelector('button,input'))?.focus();
  return e;
}
function fermer(force) {
  const e = pile.at(-1);
  if (!e || (e.options.bloque && !force)) return;
  pile.pop(); sortir(e); e.options.fin?.(); aide();
  if (pile.length) (pile.at(-1).contains(e.appelant) ? e.appelant : [...pile.at(-1).querySelectorAll('[data-cle]')].find(x => x.dataset.cle === e.retourA) || pile.at(-1).querySelector('button,input'))?.focus();
  else if (ecran === 'web') { curseur.hidden = !manette; page?.focus(); }
  else ([...vue.querySelectorAll('[data-cle]')].find(x => x.dataset.cle === e.retourA) || vue.querySelector('[data-depart]') || vue.querySelector('button'))?.focus();
}
// Le panneau est déjà fermé pour la navigation ; seule son image s'efface.
function sortir(e) {
  if (!anime() || e === ecranJeu) return e.remove();
  e.inert = true;
  e.classList.add('sort');
  setTimeout(() => e.remove(), 170);
}
// choix : [libellé, action, sous-titre, contenu à droite, contenu à gauche]
function menu(titre, sous, choix) {
  const e = ouvrir(`<div class="panneau menu liste"><h1>${esc(titre)}</h1>${sous ? `<p>${esc(sous)}</p>` : ''}${choix.map((c, i) => `<button class="ligne" data-i="${i}">${c[4] || ''}<span class="txt">${esc(c[0])}${c[2] ? `<small>${esc(c[2])}</small>` : ''}</span>${c[3] || ''}</button>`).join('')}</div>`);
  e.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (!b) return; if (e.options.fin) { choix[b.dataset.i][1](); return fermer(); } fermer(); choix[b.dataset.i][1](); });
  return e;
}
function message(titre, texte, choix = [['Compris', () => {}]]) {
  const e = ouvrir(`<div class="panneau boite"><h1>${esc(titre)}</h1><p>${esc(texte)}</p><div class="boutons">${choix.map((c, i) => `<button class="btn ${i ? '' : 'fort'}" data-i="${i}">${esc(c[0])}</button>`).join('')}</div></div>`);
  e.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (!b) return; fermer(); choix[b.dataset.i][1](); });
}
function saisir(titre, valeur) {
  return new Promise(ok => {
    let r = null, maj = false;
    const rangs = ['1234567890', 'azertyuiop', 'qsdfghjklm', "wxcvbn.-'/"];
    const e = ouvrir(`<div class="panneau saisie"><h1>${esc(titre)}</h1><input id="champ" maxlength="300" autocomplete="off" spellcheck="false"><div class="touches">${rangs.map(l => [...l].map(c => `<button data-t="${esc(c)}">${esc(c)}</button>`).join('')).join('')}<button class="l4" data-t="maj">Maj</button><button data-t="é">é</button><button data-t="è">è</button><button data-t="@">@</button><button data-t=":">:</button><button class="l4" data-t=" ">Espace</button><button class="l4" data-t="eff">Effacer</button><button class="l6" data-t="non">Annuler</button><button class="l6" data-t="vider">Tout effacer</button><button style="grid-column:span 8" data-t="ok">Valider</button></div></div>`, { fin: () => ok(r) });
    const c = e.querySelector('#champ');
    c.value = valeur;
    const valider = () => { r = c.value.trim(); fermer(); };
    e.valider = valider;
    e.effacer = () => { c.value = [...c.value].slice(0, -1).join(''); };
    e.addEventListener('click', ev => {
      const t = ev.target.closest('[data-t]')?.dataset.t;
      if (t === undefined) return;
      if (t === 'ok') valider(); else if (t === 'non') fermer(); else if (t === 'eff') e.effacer(); else if (t === 'vider') c.value = '';
      else if (t === 'maj') { maj = !maj; e.querySelectorAll('[data-t]').forEach(b => { if (b.dataset.t.length === 1 && b.dataset.t !== ' ') b.textContent = maj ? b.dataset.t.toUpperCase() : b.dataset.t; }); } else c.value += maj ? t.toUpperCase() : t;
    });
    c.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); valider(); } });
    if (manette) e.querySelector('[data-t=a]').focus(); else c.focus();
  });
}

/* ---------- Profils et dossiers ---------- */
const nouvelId = () => Math.random().toString(36).slice(2, 10);
const teinteDe = p => p?.teinte ?? TEINTES[(p?.avatar ?? 4) % 8];
const tempsTotal = p => Object.values(p.joues).reduce((s, j) => s + (j.secondes || 0), 0);
const dernierJeu = p => Object.entries(p.joues).filter(([id, j]) => j.dernier && jeu(id)).sort((a, b) => b[1].dernier - a[1].dernier)[0]?.[0];
const derniereFois = p => { const t = Math.max(0, ...Object.values(p.joues).map(j => j.dernier || 0)); return t ? quand(t) : 'Nouveau profil'; };
function quiJoue(bloque) {
  const e = ouvrir(`<div class="qui"><h1>Qui joue ?</h1><div>${D.liste.map(p => `<button data-p="${esc(p.id)}" style="--h:${teinteDe(p)}" ${p.id === D.actif ? 'data-depart' : ''}>${portrait(p)}<b>${esc(p.nom)}</b><small>${derniereFois(p)}</small></button>`).join('')}${D.liste.length < PROFILS_MAX ? `<button data-p="+"><span class="avatar ajout">${ICONES.plus}</span><b>Ajouter</b><small>${D.liste.length} sur ${PROFILS_MAX}</small></button>` : ''}</div>${bloque ? '' : `<button class="btn" data-p="gerer">${ICONES.personne}Voir mon profil</button>`}</div>`, { classe: 'plein accueil-profils', bloque });
  const teindre = () => e.style.setProperty('--h', document.activeElement?.style.getPropertyValue('--h') || 222);
  e.addEventListener('focusin', teindre); teindre();
  e.addEventListener('click', async ev => {
    const id = ev.target.closest('[data-p]')?.dataset.p;
    if (!id) return;
    if (id === '+') return creerProfil();
    fermer(true);
    if (id === 'gerer') return pageProfil();
    prendreProfil(id);
  });
}
function prendreProfil(id) {
  D.actif = id; choisi = null; reprises = {}; sauver().then(chargerReprises); eclairer(); aller('accueil');
  avis(`Bonjour ${profil().nom}`, '', portrait(profil()));
}
const carteProfil = p => `<div class="carte-profil" style="--h:${teinteDe(p)}">${portrait(p)}<div><b>${esc(p.nom)}</b><small>${p.id === principal() ? 'Profil principal' : 'Profil'}, ${tempsTotal(p) ? `${duree(tempsTotal(p))} de jeu` : 'aucune partie'}</small></div></div>`;
const PROFILS_MAX = 5;
const principal = () => etat.principal ??= D.liste[0]?.id;
async function creerProfil() {
  if (D.liste.length >= PROFILS_MAX) return message('5 profils au maximum', 'Supprime un profil avant d\'en créer un autre.');
  const n = D.liste.length, noms = D.liste.map(p => p.nom);
  const p = { id: nouvelId(), nom: `Joueur ${[1, 2, 3, 4, 5].find(i => !noms.includes(`Joueur ${i}`))}`, avatar: n % 8, favoris: [], dossiers: [], joues: {} };
  if (!await editerProfil(p, true)) return;
  D.liste.push(p); D.actif = p.id; choisi = null; reprises = {}; sauver().then(chargerReprises);
  while (pile.length) fermer(true);
  eclairer(); aller('accueil');
  avis(`Bienvenue ${p.nom}`, D.liste.length > 1 ? 'Tes sauvegardes et tes trophées commencent à zéro.' : '', ICONES.personne);
}
// Même écran pour créer et modifier. Renvoie vrai si la personne valide ; rien n'est changé sinon.
function editerProfil(p, nouveau) {
  return new Promise(ok => {
    let valide = false;
    const b = { nom: p.nom, avatar: p.avatar, teinte: p.teinte ?? TEINTES[p.avatar % 8], photo: p.photo };
    const premier = nouveau && !D.liste.length;
    const e = ouvrir(`<div class="panneau boite editeur"><div class="apercu"><span id="e-portrait"></span><b id="e-nom"></b></div><div><h1>${nouveau ? 'Nouveau profil' : 'Modifier le profil'}</h1>
    <div class="boutons"><button class="btn" data-e="nom" data-depart>${ICONES.crayon}Nom</button><button class="btn" data-e="photo">${ICONES.photo}Photo</button></div>
    <h2>Symbole</h2><div class="avatars" id="e-symboles"></div><h2>Couleur</h2><div class="avatars couleurs" id="e-couleurs"></div>
    <div class="boutons"><button class="btn fort" data-e="ok">${nouveau ? 'Créer le profil' : 'Enregistrer'}</button>${premier ? '' : '<button class="btn" data-e="non">Annuler</button>'}</div></div></div>`, { bloque: premier, fin: () => ok(valide) });
    const montrer = () => {
      const actif = document.activeElement?.dataset;
      e.querySelector('#e-portrait').innerHTML = portrait(b);
      e.querySelector('#e-nom').textContent = b.nom; e.querySelector('.apercu').style.setProperty('--h', b.teinte);
      e.querySelector('#e-symboles').innerHTML = [...Array(16).keys()].map(i => `<button data-n="${i}" aria-label="Symbole ${i + 1}" aria-pressed="${!b.photo && i === b.avatar}">${avatar(i, b.teinte)}</button>`).join('');
      e.querySelector('#e-couleurs').innerHTML = TEINTES.map((t, i) => `<button data-c="${t}" aria-label="Couleur ${i + 1}" aria-pressed="${!b.photo && t === b.teinte}" style="background:hsl(${t} 62% 46%)"></button>`).join('');
      if (actif?.n) e.querySelector(`[data-n="${actif.n}"]`).focus(); else if (actif?.c) e.querySelector(`[data-c="${actif.c}"]`).focus();
    };
    montrer();
    e.addEventListener('click', async ev => {
      const t = ev.target.closest('button'); if (!t) return;
      const { e: a, n, c } = t.dataset;
      if (n) { b.avatar = +n; b.photo = undefined; montrer(); }
      if (c) { b.teinte = +c; b.photo = undefined; montrer(); }
      if (a === 'nom') { const nom = await saisir('Nom du profil', b.nom); if (nom) { b.nom = nom.slice(0, 24); montrer(); } }
      if (a === 'photo') { const photo = await choisirImage(); if (photo) { b.photo = photo; montrer(); } }
      if (a === 'non') fermer();
      if (a === 'ok') { Object.assign(p, b); valide = true; fermer(true); }
    });
  });
}
// Photo du PC, image d'un jeu ou capture : tout sauf la première se choisit à la manette.
function choisirImage(pour = 'profil') {
  return new Promise(ok => {
    let choix = null;
    const depuis = async r => {
      if (siDemo(r) || !r) return ok(null);
      if (r.erreur) { avis(r.erreur, '', ICONES.alerte); return ok(null); }
      ok(await recadrer(r.donnees, pour !== 'profil'));
    };
    const galerie = async (titre, l, vide) => {
      if (!l.length) { message(titre, vide); return ok(null); }
      const url = await choisirDans(titre, l);
      if (!url) return ok(null);
      depuis(await borne.lirePhoto(url));
    };
    const actions = [
      [`Choisir une photo sur le ${PC}`, async () => { const c = await viaManette(pour === 'profil' ? 'Photo du profil' : 'Image du dossier', 'image'); depuis(c === null ? null : await borne.choisirPhoto(c)); }, 'JPG, PNG, WebP ou GIF'],
      ["Utiliser l'image d'un jeu", () => galerie("Image d'un jeu", etat.jeux.filter(j => j.image).map(j => ({ url: j.image, nom: j.titre })), "Aucun jeu n'a encore d'image.")],
      ['Utiliser une capture', async () => galerie('Captures', await borne.captures(), 'Aucune capture pour le moment.')],
    ];
    const e = menu('Image personnalisée', pour === 'profil' ? 'Elle est copiée dans ton profil.' : 'Elle est copiée dans ton dossier.', actions.map(([n, f, s]) => [n, () => { choix = f; }, s]));
    e.options.fin = () => setTimeout(() => (choix ? choix() : ok(null)));
  });
}
function choisirDans(titre, l) {
  return new Promise(ok => {
    let r = null;
    const e = ouvrir(`<div class="panneau galerie"><h1>${esc(titre)}</h1><div class="grille">${l.map((c, i) => `<button class="jeu" data-c="${i}" ${i ? '' : 'data-depart'}><span class="art"><img src="${esc(c.url)}" alt="" loading="lazy"></span><span>${esc(c.nom)}</span></button>`).join('')}</div><div class="boutons"><button class="btn" data-fin>Annuler</button></div></div>`, { fin: () => ok(r) });
    e.addEventListener('click', ev => { const c = ev.target.closest('[data-c]'); if (c) r = l[c.dataset.c].url; if (c || ev.target.closest('[data-fin]')) fermer(); });
  });
}
// Cadrage dans un cercle (ou un carré, pour un dossier), à la souris (glisser, molette) ou avec les boutons.
function recadrer(donnees, carre) {
  return new Promise(ok => {
    const image = new Image();
    image.onerror = () => { avis("Cette image n'a pas pu être lue", '', ICONES.alerte); ok(null); };
    image.onload = () => {
      let r = null, zoom = 1, x = 0, y = 0;
      const N = 320, base = Math.max(N / image.width, N / image.height);
      const e = ouvrir(`<div class="panneau boite recadrage ${carre ? 'carre' : ''}"><h1>Cadrer l'image</h1><canvas width="${N}" height="${N}"></canvas>
      <div class="boutons"><button class="btn" data-z="1.15" data-depart>Agrandir</button><button class="btn" data-z=".87">Réduire</button></div>
      <div class="boutons"><button class="btn" data-x="1">Gauche</button><button class="btn" data-x="-1">Droite</button><button class="btn" data-y="1">Haut</button><button class="btn" data-y="-1">Bas</button></div>
      <div class="boutons"><button class="btn fort" data-ok>Utiliser cette image</button><button class="btn" data-non>Annuler</button></div></div>`, { fin: () => ok(r) });
      const c = e.querySelector('canvas'), d = c.getContext('2d');
      const tracer = () => {
        zoom = Math.min(6, Math.max(1, zoom));
        const l = image.width * base * zoom, h = image.height * base * zoom, mx = (l - N) / 2, my = (h - N) / 2;
        x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
        d.fillStyle = '#10141f'; d.fillRect(0, 0, N, N);
        d.drawImage(image, (N - l) / 2 + x, (N - h) / 2 + y, l, h);
      };
      const zoomer = f => { const avant = zoom; zoom = Math.min(6, Math.max(1, zoom * f)); x *= zoom / avant; y *= zoom / avant; tracer(); };
      tracer();
      c.addEventListener('wheel', ev => { ev.preventDefault(); zoomer(ev.deltaY < 0 ? 1.1 : .91); }, { passive: false });
      c.addEventListener('pointerdown', ev => c.setPointerCapture(ev.pointerId));
      c.addEventListener('pointermove', ev => { if (!ev.buttons) return; const k = N / c.clientWidth; x += ev.movementX * k; y += ev.movementY * k; tracer(); });
      e.addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.z) zoomer(+b.dataset.z);
        if (b.dataset.x) { x += b.dataset.x * 24; tracer(); }
        if (b.dataset.y) { y += b.dataset.y * 24; tracer(); }
        if ('ok' in b.dataset) { r = c.toDataURL('image/jpeg', .88); fermer(); }
        if ('non' in b.dataset) fermer();
      });
    };
    image.src = donnees;
  });
}
async function modifierProfil() {
  if (!await editerProfil(profil())) return;
  sauver(); dessiner(true);
  document.querySelectorAll('.dock [data-p=profil] .avatar').forEach(a => { a.outerHTML = portrait(profil()); });
}
// Page d'un profil : qui, combien de temps, à quoi, et de quoi le changer.
function pageProfil() {
  const contenu = () => {
    const p = profil(), semaine = (p.sessions || []).filter(x => x.t > Date.now() - 7 * 864e5).reduce((a, x) => a + x.s, 0), dernier = jeu(dernierJeu(p));
    const recents = Object.entries(p.joues).filter(([id, j]) => j.dernier && jeu(id)).sort((a, b) => b[1].dernier - a[1].dernier).slice(0, 7).map(([id]) => jeu(id)), favoris = jouables(p.favoris).slice(0, 7);
    const faits = [['Temps de jeu', tempsTotal(p) ? duree(tempsTotal(p)) : 'Aucun'], ['Ces 7 derniers jours', semaine ? duree(semaine) : 'Aucun'], ['Jeux joués', Object.values(p.joues).filter(j => j.dernier).length], ['Favoris', p.favoris.length]];
    const rangee = (titre, l, sous) => l.length ? `<section><h2>${titre}</h2><div class="rangee-jeux">${l.map(j => `<button class="jeu" data-j="${esc(j.id)}" data-cle="${titre}:${esc(j.id)}"><span class="art">${art(j)}</span><span>${esc(j.titre)}</span><small>${sous(j)}</small></button>`).join('')}</div></section>` : '';
    return `<div class="banniere">${dernier ? illustre(dernier) : ''}</div><div class="identite">${portrait(p)}<div><h1>${esc(p.nom)}</h1><p>${p.id === principal() ? 'Profil principal' : `Profil ${D.liste.indexOf(p) + 1} sur ${D.liste.length}`}</p></div>
    <div class="boutons"><button class="btn fort" data-g="modifier" data-cle="modifier" data-depart>${ICONES.crayon}Modifier</button><button class="btn" data-g="changer" data-cle="changer">${ICONES.personne}Changer de profil</button><button class="btn" data-g="parties" data-cle="parties">${ICONES.horloge}Mes parties</button><button class="btn seul" data-g="supprimer" data-cle="supprimer" aria-label="Supprimer ce profil">${ICONES.corbeille}</button></div></div>
    <dl class="chiffres">${faits.map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join('')}</dl>${rangee('Joué récemment', recents, j => duree(p.joues[j.id].secondes))}${rangee('Favoris', favoris, j => sys(j.systeme).nom)}`;
  };
  const e = ouvrir(`<div class="page-profil" style="--h:${teinteDe(profil())}">${contenu()}</div>`, { classe: 'plein', page: true });
  e.redessiner = () => {
    const cle = document.activeElement?.dataset?.cle, page = e.firstElementChild;
    page.style.setProperty('--h', teinteDe(profil())); page.innerHTML = contenu();
    ([...page.querySelectorAll('[data-cle]')].find(x => x.dataset.cle === cle) || page.querySelector('[data-depart]')).focus();
  };
  e.addEventListener('click', ev => {
    const j = ev.target.closest('[data-j]')?.dataset.j, a = ev.target.closest('[data-g]')?.dataset.g;
    if (j) lancer(j);
    if (a === 'modifier') modifierProfil();
    if (a === 'changer') { fermer(); quiJoue(); }
    if (a === 'parties') activite();
    if (a === 'supprimer') supprimerProfil();
  });
}
function supprimerProfil() {
  const p = profil();
  if (D.liste.length > 1 && p.id === principal()) return message('Profil principal', "Il garde les sauvegardes d'origine des émulateurs. Tu peux changer son nom et son image, mais pas le supprimer.");
  if (D.liste.length < 2) return message('Dernier profil', 'Crée un autre profil avant de supprimer celui-ci.');
  message(`Supprimer ${p.nom} ?`, 'Ses favoris, ses dossiers et son temps de jeu seront effacés. Ses sauvegardes et ses captures restent sur le disque, mais aucun profil ne pourra plus les ouvrir.', [['Annuler', () => {}], ['Supprimer', () => { D.liste = D.liste.filter(x => x !== p); D.actif = D.liste[0].id; sauver(); if (pile.at(-1)?.options.page) fermer(true); aller('accueil'); quiJoue(true); }]]);
}

// À la manette, les fichiers se choisissent dans Borne. À la souris, dans la fenêtre de Windows (undefined).
function viaManette(titre, genre, systeme, dossier) {
  if (!manette || borne.demo) return Promise.resolve(undefined);
  return new Promise(ok => {
    let choix = null, ici = null;
    const e = ouvrir('<div class="panneau menu liste"></div>', { fin: () => ok(choix) });
    const aller = async chemin => {
      const r = await borne.explorer(chemin, genre, systeme).catch(() => null);
      if (!r || !pile.includes(e)) return;
      ici = r.chemin;
      const lignes = [...(ici ? [['haut', r.parent || '', 'Dossier précédent', ICONES.retour]] : []), ...(dossier && ici ? [['pris', ici, 'Utiliser ce dossier', '']] : []),
        ...r.dossiers.map(d => ['aller', d.chemin, d.nom, ICONES.dossier]), ...(dossier ? [] : r.fichiers.map(f => ['pris', f.chemin, f.nom, '']))];
      e.firstElementChild.innerHTML = `<h1>${esc(titre)}</h1><p>${esc(r.erreur ? 'Ce dossier ne peut pas être ouvert.' : ici || 'Où chercher ?')}</p>${lignes.map(([a, c, n, svg]) => `<button class="ligne" data-x="${a}" data-c="${esc(c)}">${svg ? `<span class="picto">${svg}</span>` : ''}<span class="txt">${esc(n)}</span></button>`).join('')}${ici && !r.dossiers.length && (dossier || !r.fichiers.length) ? '<p>Rien à choisir ici.</p>' : ''}`;
      e.firstElementChild.scrollTop = 0;
      (e.querySelector('[data-x]:not([data-x=haut])') || e.querySelector('button'))?.focus();
    };
    e.addEventListener('click', ev => { const b = ev.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'pris') { choix = b.dataset.c; fermer(); } else aller(b.dataset.c || null); });
    aller(null);
  });
}

/* ---------- Mes parties ---------- */
function activite() {
  const p = profil(), s = [...(p.sessions || [])].reverse(), semaine = s.filter(x => x.t > Date.now() - 7 * 864e5), nom = id => jeu(id)?.titre || 'Jeu retiré';
  const total = Object.values(p.joues).reduce((a, j) => a + (j.secondes || 0), 0);
  const jeux = Object.entries(p.joues).filter(([id, j]) => j.secondes && jeu(id)).sort((a, b) => b[1].secondes - a[1].secondes).slice(0, 5);
  const e = ouvrir(`<div class="panneau menu liste"><h1>Mes parties</h1><dl class="faits"><div><dt>Au total</dt><dd>${total ? duree(total) : 'Aucune partie'}</dd></div><div><dt>Ces 7 derniers jours</dt><dd>${semaine.length ? duree(semaine.reduce((a, x) => a + x.s, 0)) : 'Aucune partie'}</dd></div></dl>
  ${jeux.length ? '<h2>Les plus joués</h2>' : ''}${jeux.map(([id, j]) => `<button class="ligne" data-j="${esc(id)}"><span class="mini">${art(jeu(id))}</span><span class="txt">${esc(nom(id))}<small>${duree(j.secondes)}</small></span></button>`).join('')}
  ${s.length ? '<h2>Dernières parties</h2>' : ''}${s.slice(0, 10).map(x => `<button class="ligne" data-j="${esc(x.jeu)}"><span class="txt">${esc(nom(x.jeu))}<small>${moment(x.t)}</small></span><em>${x.s < 60 ? '< 1 min' : duree(x.s)}</em></button>`).join('')}</div>`);
  e.addEventListener('click', ev => { const b = ev.target.closest('[data-j]'); if (!b || !jeu(b.dataset.j)) return; if (!enJeu) choisi = b.dataset.j; lancer(b.dataset.j); });
}
const moment = t => `${quand(t)} à ${new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;

/* ---------- Sauvegardes et image d'un jeu ---------- */
async function sauvegardes(id) {
  const j = jeu(id), l = await borne.copies(id).catch(() => []);
  if (!l.length) return message('Sauvegardes', "Aucune copie pour le moment. Borne en fait une après chaque partie où le jeu a enregistré quelque chose, et garde les 10 dernières.");
  const quoi = c => c.genre === 'avant' ? 'Avant la première partie suivie par Borne' : c.genre === 'retour' ? 'Avant un retour en arrière' : c.secondes >= 60 ? `Après ${duree(c.secondes)} de jeu` : 'Après une courte partie';
  menu('Sauvegardes', `${j.titre}. Choisis le moment où revenir.`, l.map(c => [moment(+c.id), () => message('Revenir à cette sauvegarde ?', `${moment(+c.id)}. ${quoi(c)}. L'état actuel est copié avant, tu pourras y revenir.${j.systeme === 'ps2' ? ' La carte mémoire contient aussi tes autres jeux PS2 : ils reviendront au même moment.' : ''}`, [['Annuler', () => {}], ['Revenir', async () => {
    const r = await borne.remettre(id, c.id).catch(e => ({ erreur: e.message }));
    if (r.erreur) message("La sauvegarde n'a pas changé", r.erreur); else avis('Sauvegarde remise en place', jeu(id).titre, jeu(id));
  }]]), quoi(c)]));
}
const moteurDe = j => { const m = emulateurDe(j); return m && !m.sansImage && ReglagesJeu.CHOIX[m.id] ? m.id : null; };
function choisirMoteurJeu(id) {
  const j = jeu(id), poser = async cle => majEtat(await borne.moteurJeu(id, cle), 'Émulateur du jeu enregistré');
  menu('Émulateur', `${j.titre}. Chaque émulateur a ses propres sauvegardes : en changer ne les efface pas, mais ta partie peut ne pas y apparaître.`, [
    ['Automatique', () => poser(null), j.systeme === 'nds' ? "Celui où se trouve ta partie la plus récente" : 'Le premier disponible', '', `<em>${j.moteurChoisi ? '' : 'Choisi'}</em>`],
    ...sys(j.systeme).prets.map(p => [p.nom, () => poser(p.cle), '', '', `<em>${j.moteurChoisi === p.cle ? 'Choisi' : ''}</em>`]),
  ]);
}
function reglagesImage(id) {
  const j = jeu(id), c = ReglagesJeu.CHOIX[moteurDe(j)], tous = profil().image ||= {}, r = tous[id] || {}, conseil = ReglagesJeu.base(moteurDe(j), profil().conseils, etat.performances === 'petit');
  const nomDe = (k, v) => c[k][1].find(([x]) => x === v)?.[1];
  menu("Réglages d'image", `${j.titre}. Appliqués au prochain lancement.`, [
    ...Object.entries(c).map(([k, [nom, l]]) => [nom, () => menu(nom, j.titre, [...(conseil[k] ? [[undefined, `Conseillé : ${nomDe(k, conseil[k])}`], ['emulateur', "Réglage de l'émulateur"]] : [[undefined, "Réglage de l'émulateur"]]), ...l].map(([v, n]) => [n, () => {
      const neuf = { ...r }; if (v) neuf[k] = v; else delete neuf[k];
      if (Object.keys(neuf).length) tous[id] = neuf; else delete tous[id];
      sauver(); reglagesImage(id);
    }, '', `<em>${r[k] === v ? 'Choisi' : ''}</em>`])), '', `<em>${esc(nomDe(k, r[k]) || (conseil[k] && !r[k] ? `${nomDe(k, conseil[k])} (conseillé)` : "Réglage de l'émulateur"))}</em>`]),
    ...(Object.keys(r).length ? [['Tout remettre par défaut', () => { delete tous[id]; sauver(); avis('Réglages par défaut remis', j.titre, j); }]] : []),
  ]);
}

/* ---------- Mises à jour ---------- */
async function chercherMaj(demandee) {
  if (nouvelle?.nouvelle && demandee) return installerMaj();
  const r = await borne.maj().catch(e => ({ erreur: e.message }));
  if (r.demo) return demandee && siDemo(r);
  nouvelle = r;
  if (r.nouvelle && !enJeu) avis(`Borne ${r.version} est disponible`, 'Réglages, Système', ICONES.maj);
  else if (demandee) r.erreur ? avis('Recherche de mise à jour impossible', 'Vérifie ta connexion à Internet.', ICONES.alerte) : avis('Borne est à jour', '', ICONES.maj);
  if (ecran === 'reglages' && !pile.length) dessiner(true);
}
function installerMaj() {
  if (nouvelle.complete) return message(`Version ${nouvelle.version}`, "Cette mise à jour change aussi le moteur de Borne : elle doit être installée à la main, depuis GitHub.");
  if (enJeu) return avis('Mise à jour impossible', "Ferme d'abord le jeu en cours.", ICONES.alerte);
  message(`Installer la version ${nouvelle.version} ?`, 'Borne se ferme et se rouvre toute seule. Tes jeux, profils et sauvegardes ne changent pas.', [['Annuler', () => {}], ['Installer', async () => {
    avis('Installation en cours', 'Borne va se rouvrir toute seule.', ICONES.maj);
    const r = await borne.installerMaj().catch(e => ({ erreur: e.message }));
    if (r.erreur) message("La mise à jour n'est pas installée", r.erreur);
  }]]);
}

/* ---------- Fond d'écran ---------- */
const nomFond = () => { const f = profil()?.fond; return !f ? 'Par défaut' : f.type === 'anime' ? Fonds.SCENES[f.scene]?.nom ?? '' : f.type === 'video' ? 'Ma vidéo' : 'Mon image'; };
function choisirFond() {
  const p = profil();
  let teinte = p.fond?.teinte ?? p.teinte ?? 214;
  const e = ouvrir(`<div class="panneau menu liste fonds"><h1>Fond d'écran</h1><p>Il s'affiche partout sauf sur un jeu, qui garde son propre fond.</p>
  <div class="vignettes"><button data-f=""><span class="vig">${paysage({ titre: 'Borne', systeme: '' }, 222)}</span>Par défaut</button>${Object.entries(Fonds.SCENES).map(([k, s]) => `<button data-f="${k}"><canvas class="vig" width="240" height="135"></canvas>${s.nom}</button>`).join('')}</div>
  <h2>Couleur des fonds animés</h2><div class="avatars couleurs">${TEINTES.map((t, i) => `<button data-c="${t}" aria-label="Couleur ${i + 1}" style="background:hsl(${t} 62% 46%)"></button>`).join('')}</div>
  <h2>À toi</h2>${ligne('', `Image ou vidéo du ${PC}`, 'JPG, PNG, GIF, MP4, WebM', '', 'data-s="fichier"')}${ligne('', 'Une capture d\'écran', 'Prise depuis le menu pause', '', 'data-s="capture"')}
  <button class="btn fort" data-fini>Terminé</button></div>`, { fin: () => { sauver(); dessiner(true); } });
  const montrer = () => {
    const f = p.fond;
    e.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', f ? f.type === 'anime' && b.dataset.f === f.scene : !b.dataset.f));
    e.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.c === teinte));
  };
  const colorer = () => e.querySelectorAll('[data-f] canvas').forEach(c => Fonds.vignette(c, c.parentNode.dataset.f, teinte));
  const poser = f => { if (f) p.fond = f; else delete p.fond; decor(null); montrer(); sauver(); };
  colorer(); montrer();
  (e.querySelector('[data-f][aria-pressed=true]') || e.querySelector('[data-f]')).focus();
  e.addEventListener('click', async ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if ('fini' in b.dataset) return fermer();
    if ('f' in b.dataset) return poser(b.dataset.f ? { type: 'anime', scene: b.dataset.f, teinte } : null);
    if (b.dataset.c) { teinte = +b.dataset.c; colorer(); return poser({ type: 'anime', scene: p.fond?.scene || 'vagues', teinte }); }
    if (!b.dataset.s) return;
    let source = 'fichier';
    if (b.dataset.s === 'capture') {
      const l = await borne.captures();
      if (!l.length) return message('Captures', 'Aucune capture pour le moment.');
      source = await choisirDans('Captures', l);
      if (!source) return;
    }
    const chemin = source === 'fichier' ? await viaManette("Fond d'écran", 'fond') : undefined;
    if (chemin === null) return;
    const r = await borne.choisirFond(source, chemin).catch(() => ({ erreur: "Le fichier n'a pas pu être copié." }));
    if (siDemo(r) || !r) return;
    if (r.erreur) return avis(r.erreur, '', ICONES.alerte);
    poser(r);
  });
}

/* ---------- Images des jeux ---------- */
borne.sur('jaquette', r => {
  const j = r && jeu(r.id);
  if (!j) return;
  Object.assign(j, r);
  if (!enJeu && !pile.length && ['accueil', 'biblio'].includes(ecran)) dessiner(true);
});
async function chercherJaquettes(tout) {
  const r = await borne.chercherJaquettes(!!tout).catch(e => ({ trouvees: 0, panne: e.message }));
  if (!tout || siDemo(r)) return;
  dessiner(true);
  if (r.panne) avis('La recherche a échoué', 'Vérifie ta connexion à Internet.', ICONES.alerte);
  else avis(r.trouvees ? `${r.trouvees} image${r.trouvees > 1 ? 's' : ''} ajoutée${r.trouvees > 1 ? 's' : ''}` : 'Aucune nouvelle image trouvée', '', ICONES.photo);
}
function changerImage(id, fond) {
  const j = jeu(id);
  const poser = async source => {
    const chemin = source === 'fichier' ? await viaManette(`${fond ? 'Fond' : 'Image'} de ${j.titre}`, 'image') : undefined;
    if (chemin === null) return;
    const r = await (fond ? borne.fondJeu : borne.imageJeu)(id, source, chemin);
    if (siDemo(r) || !r) return;
    if (r.erreur) return avis(r.erreur, '', ICONES.alerte);
    Object.assign(j, r); dessiner(true); avis(fond ? 'Fond changé' : 'Image changée', j.titre, j);
  };
  menu(fond ? 'Fond du jeu' : 'Image du jeu', fond ? `${j.titre}. Ton fond d'écran, dans Réglages, ne change pas.` : j.titre, [
    [`Choisir une image sur le ${PC}`, () => poser('fichier'), 'JPG, PNG, WebP, GIF ou BMP'],
    ['Utiliser une capture', async () => { const l = await borne.captures(); if (!l.length) return message('Captures', 'Aucune capture pour le moment.'); const url = await choisirDans('Captures', l); if (url) poser(url); }],
    ...((fond ? j.fondChoisi : j.choisie) ? [["Remettre l'image d'origine", async () => { await poser('origine'); chercherJaquettes(); }]] : []),
  ]);
}

async function nouveauDossier(avec) {
  const nom = await saisir('Nom du dossier', '');
  if (!nom) return;
  const d = { id: nouvelId(), nom: nom.slice(0, 32), jeux: [] };
  profil().dossiers.push(d); if (avec) ranger(avec, d); sauver();
  if (avec) { avis(`Ajouté à ${d.nom}`, jeu(avec)?.titre, jeu(avec) || ICONES.dossier); dessiner(true); } else { choisi = 'd:' + d.id; aller('accueil'); ouvrirDossier(d.id); remplir(d.id); }
}
// Un dossier s'ouvre dans une fenêtre, par-dessus l'accueil.
function ouvrirDossier(id) {
  const contenu = d => {
    const l = jeuxDe(d), n = l.length;
    return `<div class="halo ${d.teinte == null ? '' : 'teinte'}" ${d.teinte == null ? '' : `style="--d:${+d.teinte}"`} aria-hidden="true">${d.teinte != null ? '' : d.style === 'image' && d.photo ? mosaique(d) : l[0] ? illustre(l[0]) : ''}</div><div class="entete-fen"><span class="signe ${n || d.style ? 'couverture' : ''}">${n || d.style ? mosaique(d) : ICONES.dossier}</span><div><h1>${esc(d.nom)}</h1><p>${n ? `${n} jeu${n > 1 ? 'x' : ''}` : 'Ce dossier est vide.'}</p></div><button class="btn" data-a="optionsDossier" data-id="${esc(id)}" data-cle="modifier">${ICONES.points}Modifier</button></div><div class="grille">${l.map((j, i) => `<button class="jeu" data-a="lancer" data-id="${esc(j.id)}" data-cle="j:${esc(j.id)}" ${i ? '' : 'data-depart'}><span class="art">${art(j)}</span><span>${esc(j.titre)}${reprisePrete(j) ? '<small>En veille</small>' : ''}</span></button>`).join('')}<button class="jeu" data-a="remplir" data-id="${esc(id)}" data-cle="remplir" ${n ? '' : 'data-depart'}><span class="art ajout">${ICONES.plus}</span><span>Ajouter ou retirer</span></button></div>`;
  };
  const trouver = () => profil()?.dossiers.find(d => d.id === id), d = trouver();
  if (!d) return;
  const e = ouvrir(`<div class="panneau galerie dossier">${contenu(d)}</div>`, { dossier: id });
  e.redessiner = () => {
    const d = trouver(), cle = document.activeElement?.dataset?.cle;
    if (!d) return fermer();
    e.firstElementChild.innerHTML = contenu(d);
    ([...e.querySelectorAll('[data-cle]')].find(x => x.dataset.cle === cle) || e.querySelector('[data-depart]') || e.querySelector('button')).focus();
  };
}
function remplir(id) {
  const d = profil().dossiers.find(x => x.id === id), vide = !d.jeux.length;
  // Seulement les jeux libres et ceux de ce dossier : un jeu ne peut pas être dans deux dossiers.
  const libres = etat.jeux.filter(j => [undefined, d].includes(dossierDe(j.id))), pris = etat.jeux.length - libres.length;
  const ailleurs = pris > 1 ? `${pris} jeux sont déjà rangés dans d'autres dossiers.` : pris ? "1 jeu est déjà rangé dans un autre dossier." : '';
  const aide = libres.length ? `Choisis les jeux à y ranger.${ailleurs ? ` ${ailleurs}` : ''}` : etat.jeux.length ? 'Tous tes jeux sont déjà rangés dans d\'autres dossiers.' : "Tu n'as pas encore de jeu.";
  const e = ouvrir(`<div class="panneau menu liste"><h1>${esc(d.nom)}</h1><p>${esc(aide)}</p>${libres.map(j => ligne('', j.titre, sys(j.systeme).nom, `<em>${d.jeux.includes(j.id) ? 'Ajouté' : ''}</em>`, `data-j="${esc(j.id)}"`)).join('')}<button class="btn fort" data-fini>Terminé</button></div>`, { fin: () => { sauver(); dessiner(); if (vide && d.jeux.length) e.retourA = 'j:' + jeuxDe(d)[0]?.id; } });
  e.addEventListener('click', ev => {
    if (ev.target.closest('[data-fini]')) return fermer();
    const b = ev.target.closest('[data-j]'); if (!b) return;
    const dedans = d.jeux.includes(b.dataset.j);
    ranger(b.dataset.j, dedans ? null : d);
    b.querySelector('em').textContent = dedans ? '' : 'Ajouté';
  });
}
const COUVERTURES = [[undefined, 'Ses jeux'], ['symbole', 'Symbole'], ['image', 'Image']], TRIS = [[undefined, "Ordre d'ajout"], ['nom', 'De A à Z'], ['recent', 'Derniers joués']];
// Rien n'est changé avant « Enregistrer ».
function personnaliserDossier(d) {
  const b = { nom: d.nom, style: d.style, symbole: d.symbole ?? 0, photo: d.photo, teinte: d.teinte, tri: d.tri }, l = jeuxDe(d);
  const e = ouvrir(`<div class="panneau boite editeur"><div class="apercu"><span id="d-vue"></span><b id="d-nom"></b></div><div><h1>Personnaliser le dossier</h1>
  <div class="boutons"><button class="btn" data-e="nom" data-cle="nom" data-depart>${ICONES.crayon}Nom</button></div>
  <h2>Couverture</h2><span class="segments" id="d-styles"></span><div class="avatars" id="d-symboles"></div><h2>Couleur</h2><div class="avatars couleurs" id="d-couleurs"></div><h2>Ordre des jeux</h2><span class="segments" id="d-tris"></span>
  <div class="boutons"><button class="btn fort" data-e="ok">Enregistrer</button><button class="btn" data-e="non">Annuler</button></div></div></div>`);
  const choix = (k, liste, actuel) => liste.map(([v, n]) => `<button data-${k}="${v || ''}" data-cle="${k}:${v || ''}" aria-pressed="${v === actuel}">${n}</button>`).join('');
  const montrer = () => {
    const cle = document.activeElement?.dataset?.cle;
    e.querySelector('#d-vue').innerHTML = mosaique(b, l); e.querySelector('#d-nom').textContent = b.nom;
    e.querySelector('.apercu').style.setProperty('--h', b.teinte ?? 222);
    e.querySelector('#d-styles').innerHTML = choix('s', COUVERTURES, b.style); e.querySelector('#d-tris').innerHTML = choix('o', TRIS, b.tri);
    e.querySelector('#d-symboles').hidden = b.style !== 'symbole';
    e.querySelector('#d-symboles').innerHTML = [...Array(16).keys()].map(i => `<button data-n="${i}" data-cle="n:${i}" aria-label="Symbole ${i + 1}" aria-pressed="${i === b.symbole}">${avatar(i, b.teinte ?? 214)}</button>`).join('');
    e.querySelector('#d-couleurs').innerHTML = `<button class="auto" data-c="" data-cle="c:" aria-label="Couleur automatique" aria-pressed="${b.teinte == null}"></button>` + TEINTES.map((t, i) => `<button data-c="${t}" data-cle="c:${t}" aria-label="Couleur ${i + 1}" aria-pressed="${t === b.teinte}" style="background:hsl(${t} 62% 46%)"></button>`).join('');
    [...e.querySelectorAll('[data-cle]')].find(x => x.dataset.cle === cle)?.focus();
  };
  montrer();
  e.addEventListener('click', async ev => {
    const t = ev.target.closest('button')?.dataset; if (!t) return;
    if (t.n) b.symbole = +t.n;
    if (t.c !== undefined) b.teinte = t.c ? +t.c : undefined;
    if (t.o !== undefined) b.tri = t.o || undefined;
    if (t.s === 'image') { const photo = await choisirImage('dossier'); if (photo) { b.photo = photo; b.style = 'image'; } } else if (t.s !== undefined) b.style = t.s || undefined;
    if (t.e === 'nom') { const nom = await saisir('Nom du dossier', b.nom); if (nom) b.nom = nom.slice(0, 32); }
    if (t.e === 'non') return fermer();
    if (t.e === 'ok') { if (b.style !== 'image') delete b.photo; Object.assign(d, b); if (!b.photo) delete d.photo; sauver(); fermer(); return dessiner(true); }
    montrer();
  });
}
function deplacerDossier(id) {
  const l = profil().dossiers, i = l.findIndex(x => x.id === id), d = l[i];
  const vers = n => { l.splice(i, 1); l.splice(n, 0, d); sauver(); dessiner(true); deplacerDossier(id); };
  menu(d.nom, `Place ${i + 1} sur ${l.length}`, [...(i ? [['Avancer', () => vers(i - 1)]] : []), ...(i < l.length - 1 ? [['Reculer', () => vers(i + 1)]] : []), ['Terminé', () => {}]]);
}
function optionsDossier(id) {
  const p = profil(), d = p.dossiers.find(x => x.id === id);
  menu(d.nom, '', [
    ['Choisir les jeux', () => remplir(id)],
    ['Personnaliser', () => personnaliserDossier(d), 'Nom, couverture, couleur et ordre des jeux'],
    ...(p.dossiers.length > 1 ? [["Déplacer sur l'accueil", () => deplacerDossier(id), 'Changer sa place parmi tes dossiers']] : []),
    ['Supprimer le dossier', () => message(`Supprimer ${d.nom} ?`, "Ses jeux reviennent sur l'accueil.", [['Annuler', () => {}], ['Supprimer', () => { p.dossiers = p.dossiers.filter(x => x !== d); sauver(); dessiner(); }]])],
  ]);
}

/* ---------- Jeux ---------- */
function favori(id) {
  const p = profil(), j = jeu(id);
  if (!j) return;
  const oui = !p.favoris.includes(id);
  p.favoris = oui ? [...p.favoris, id] : p.favoris.filter(x => x !== id);
  sauver(); avis(oui ? 'Ajouté aux favoris' : 'Retiré des favoris', j.titre, j);
  if (filtre === 'favoris' && ecran === 'biblio') dessiner(true);
}
function options(id) {
  const p = profil(), j = jeu(id);
  if (!j) return;
  menu(j.titre, sys(j.systeme).nom + (j.serie ? `, ${j.serie}` : ''), [
    ...(reprisePrete(j) && enJeu !== id ? [['Reprendre la partie en veille', () => lancer(id), quand(reprisePrete(j).date)], ['Démarrer normalement', () => message('Démarrer normalement ?', 'Le jeu repart du début, avec tes sauvegardes. La partie en veille sera effacée après une minute de jeu.', [['Annuler', () => {}], ['Démarrer', () => lancer(id, true)]])]] : [['Jouer', () => lancer(id)]]),
    [p.favoris.includes(id) ? 'Retirer des favoris' : 'Ajouter aux favoris', () => favori(id)],
    dossierDe(id) ? [`Retirer du dossier ${dossierDe(id).nom}`, () => { const d = dossierDe(id); ranger(id); sauver(); avis(`Retiré de ${d.nom}`, j.titre, j); dessiner(true); }]
      : ['Ranger dans un dossier', () => menu('Ranger dans un dossier', j.titre, [
        ...p.dossiers.map(d => [d.nom, () => { ranger(id, d); sauver(); avis(`Ajouté à ${d.nom}`, j.titre, j); dessiner(true); }, '', '', `<span class="picto couverture">${mosaique(d)}</span>`]),
        ['Nouveau dossier', () => nouveauDossier(id), '', '', `<span class="picto">${ICONES.plus}</span>`]])],
    ['Sauvegardes', () => sauvegardes(id), 'Revenir à une partie précédente'],
    ...(sys(j.systeme).prets?.length > 1 ? [['Émulateur', () => choisirMoteurJeu(id), emulateurDe(j).nom]] : []),
    ...(moteurDe(j) ? [["Réglages d'image", () => reglagesImage(id), "Résolution, format et fluidité"]] : []),
    ["Changer l'image", () => changerImage(id)],
    ['Changer le fond', () => changerImage(id, true)],
    ["Réglages de l'émulateur", () => moteur(j.systeme)],
    ["Montrer le fichier", async () => siDemo(await borne.montrer(id))],
  ]);
}
async function lancer(id, normal = false) {
  // Un jeu choisi dans un dossier ou une page de profil : ces fenêtres se ferment, et le menu PS dessous aussi.
  const sortirDuDossier = () => { venuDAilleurs = false; while (pile.length && pile.at(-1) !== ecranJeu) fermer(true); };
  if (enJeu === id) { sortirDuDossier(); return reprendre(); }
  if (enJeu) {
    if (!enPause) return;
    if (veillable(jeu(enJeu))) return message(`Fermer ${jeu(enJeu).titre} ?`, `Un seul jeu peut tourner à la fois. En veille, tu le reprendras exactement ici après ${jeu(id).titre}.`, [['Annuler', () => {}], ['Mettre en veille et lancer', () => mettreEnVeille(id)], ['Fermer et lancer', () => { suivant = id; borne.arreter(); }]]);
    return message(`Fermer ${jeu(enJeu).titre} ?`, `Un seul jeu peut tourner à la fois. Ce qui n'est pas sauvegardé sera perdu avant de lancer ${jeu(id).titre}.`, [['Annuler', () => {}], ['Fermer et lancer', () => { suivant = id; borne.arreter(); }]]);
  }
  sortirDuDossier();
  const j = jeu(id);
  enJeu = id; joueur = D.actif;
  bruit('lance'); rythme();
  const r = await borne.lancer(id, { normal, luminosite: profil().luminosite, vibrations: profil().vibrations, type: typeManette(), image: ReglagesJeu.pour(moteurDe(jeu(id)), profil().image?.[id], profil().conseils, etat.performances === 'petit') }).catch(e => ({ erreur: e.message }));
  if (!r.ok) {
    enJeu = null; rythme();
    if (r.moteurManquant) return moteur(r.moteurManquant);
    if (r.externe) { const jo = profil().joues[id] ||= { secondes: 0 }; jo.dernier = Date.now(); sauver(); return; }
    return message('Le jeu n\'a pas démarré', r.erreur);
  }
  moteurJeu = r.moteur; infosPause = {};
  ecranJeu = ouvrir('', { classe: 'plein pause', bloque: true });
  dessinerPause();
  animer(ecranJeu, 'arrive');
  rythme();
  if (borne.demo) basculerPause();
}

/* ---------- Menu pause ---------- */
let ecranJeu = null, moteurJeu = '', enPause = false, occupe = false, infosPause = {}, joueur = null, suivant = null;
const RANGS = ['platine', 'or', 'argent', 'bronze'];
function dessinerPause() {
  const j = jeu(enJeu), p = D.liste.find(x => x.id === joueur), i = infosPause, jo = p?.joues[j.id];
  const carte = (a, cls, visuel, sous, titre, attrs = '') => `<button class="carte ${cls}" data-p="${a}" ${attrs}>${visuel}<span class="legende"><small>${esc(sous)}</small><b>${esc(titre)}</b></span></button>`;
  const icone = (a, svg, nom) => `<button data-p="${a}" aria-label="${esc(nom)}">${svg}<span>${esc(nom)}</span></button>`;
  const texte = borne.demo ? `Aperçu : l'application lancerait ce jeu avec ${moteurJeu}.` : !enPause ? `En cours dans ${moteurJeu}. Le bouton PS ouvre ce menu.` : i.gele ? 'Jeu en pause' : 'Le jeu continue derrière ce menu.';
  ecranJeu.innerHTML = `<div class="fige"></div><div class="titre"><h1>${esc(j.titre)}</h1><p>${esc(texte)}</p><p class="manette-pause">${charge ? `<span>${pile_(charge)}Manette : ${texteBatterie(charge)}</span>` : ''}</p></div>
  <div class="cartes">${carte('reprendre', 'jaquette', `<span class="art">${illustre(j)}</span>`, 'Continuer la partie', 'Reprendre', 'data-depart')}
  ${i.trophees ? carte('trophees', '', `<span class="coupes">${['argent', 'or', 'bronze'].map(r => `<span class="${r}">${COUPES[r]}<b>${i.trophees.compte[r]}</b></span>`).join('')}</span>`, `${i.trophees.liste.filter(t => t.obtenu).length} sur ${i.trophees.liste.length} obtenus`, 'Trophées') : ''}
  ${carte('temps', '', `<span class="chiffre">${i.secondes >= 60 ? duree(i.secondes) : '< 1 min'}</span>`, `Au total : ${duree((jo?.secondes || 0) + (i.secondes || 0))}`, 'Temps de cette partie')}
  ${i.image || borne.demo ? carte('capture', '', `<span class="art vignette">${i.image ? `<img src="${i.image}" alt="">` : art(j)}</span>`, i.capture ? 'Enregistrée' : 'Garder cette image', 'Capture d\'écran') : ''}</div>
  <nav class="dock" aria-label="Menu rapide">${icone('accueil', ICONES.maison, 'Accueil')}${icone('fiche', `<span class="logo">${art(j)}</span>`, j.titre)}${icone('web', ICONES.web, 'Navigateur')}${icone('captures', ICONES.photo, 'Captures')}${icone('son', ICONES.son, 'Son')}${icone('reglages', ICONES.reglages, 'Réglages')}${icone('profil', portrait(profil()), 'Profil')}${icone('alimentation', ICONES.marche, 'Alimentation')}</nav>`;
  const fond = i.image || j.fond;
  if (fond) ecranJeu.querySelector('.fige').style.backgroundImage = `url("${fond}")`; else ecranJeu.querySelector('.fige').innerHTML = paysage(j, sys(j.systeme).teinte, true);
  ecranJeu.onclick = e => { const b = e.target.closest('[data-p]'); if (b) PAUSE[b.dataset.p](b); };
}
const PAUSE = {
  reprendre: () => reprendre(),
  trophees: () => listeTrophees(),
  temps: () => { const p = D.liste.find(x => x.id === joueur), jo = p.joues[enJeu]; message('Temps de jeu', `Cette partie : ${duree(infosPause.secondes)}. Avant elle : ${duree(jo?.secondes)}. Les pauses ne comptent pas.`); },
  capture: async () => {
    if (infosPause.capture) return captures();
    const r = await borne.enregistrerCapture().catch(() => null);
    if (siDemo(r)) return;
    if (!r) return avis("La capture n'a pas pu être enregistrée", '', ICONES.alerte);
    infosPause.capture = true;
    ecranJeu.querySelector('[data-p=capture] small').textContent = 'Enregistrée';
    avis('Capture enregistrée', borne.mac ? 'Dossier personnel, Borne, Captures' : 'Documents, Borne, Captures', ICONES.photo);
  },
  accueil: () => quitterMenu(() => aller('accueil')), web: () => quitterMenu(() => aller('web')), reglages: () => quitterMenu(() => aller('reglages')),
  profil: () => pageProfil(), fiche: () => ficheJeu(), captures: () => captures(), son: () => son(), alimentation: () => alimentation(),
};
// Laisse le jeu figé et rend la main aux autres écrans ; le bouton PS ramène le menu pause.
function quitterMenu(suite) {
  if (borne.demo) { borne.arreter(); return suite(); }
  while (pile.length) { const e = pile.pop(); e.remove(); }
  borne.auDessus(false);
  relacher = true;
  suite();
}
function montrerPause() {
  // Sans passer par fermer(), qui rendrait le focus à la page web cachée dessous.
  while (pile.length) { const e = pile.pop(); e.remove(); e.options.fin?.(); }
  if (page) page.blur();
  curseur.hidden = true;
  dessinerPause();
  couche.append(ecranJeu); pile.push(ecranJeu); aide(); rythme();
  if (enPause) animer(ecranJeu, 'arrive');
  ecranJeu.querySelector('[data-depart]').focus();
}
// Logo du jeu en cours : ses infos, et de quoi le fermer sans passer par Alimentation.
function ficheJeu() {
  const j = jeu(enJeu), s = sys(j.systeme), i = infosPause, jo = D.liste.find(x => x.id === joueur)?.joues[j.id], t = i.trophees;
  const faits = [['Console', s.nom], ['Émulateur', moteurJeu], ['Cette partie', i.secondes >= 60 ? duree(i.secondes) : "Moins d'une minute"], ['Temps de jeu total', duree((jo?.secondes || 0) + (i.secondes || 0))], ['Partie précédente', quand(jo?.dernier)], ...(t ? [['Trophées', `${t.liste.filter(x => x.obtenu).length} sur ${t.liste.length}`]] : [])];
  const e = ouvrir(`<div class="panneau boite fiche-jeu"><div class="logo">${art(j)}</div><div><h1>${esc(j.titre)}</h1><dl class="faits">${faits.map(([n, v]) => `<div><dt>${n}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>
  <div class="boutons"><button class="btn fort" data-g="reprendre" data-depart>Reprendre</button><button class="btn" data-g="fermer">${ICONES.fermer}Fermer le jeu</button>${t ? '<button class="btn" data-g="trophees">Trophées</button>' : ''}<button class="btn" data-g="changer">Changer de jeu</button></div></div>`);
  e.addEventListener('click', ev => {
    const a = ev.target.closest('[data-g]')?.dataset.g;
    if (a === 'reprendre') { fermer(); reprendre(); }
    if (a === 'fermer') confirmerFermeture();
    if (a === 'trophees') listeTrophees();
    if (a === 'changer') changerDeJeu();
  });
}
const confirmerFermeture = () => (veillable(jeu(enJeu))
  ? message(`Fermer ${jeu(enJeu).titre} ?`, `En veille, tu reprendras exactement ici. En fermant le jeu, ce qui n'est pas sauvegardé sera perdu.${emulateurDe(jeu(enJeu)).id === 'rpcs3' ? " Si le jeu te pose une question (Oui ou Non), réponds avant de le mettre en veille." : ''}`, [['Annuler', () => {}], ['Mettre en veille', () => mettreEnVeille()], ['Fermer le jeu', () => borne.arreter()]])
  : message(`Fermer ${jeu(enJeu).titre} ?`, "Ce qui n'est pas sauvegardé dans le jeu sera perdu.", [['Annuler', () => {}], ['Fermer le jeu', () => borne.arreter()]]));
// Émulateurs capables de garder une partie telle quelle (src/reprise.js).
const veillable = j => { const m = emulateurDe(j); return !!m && !m.sansVeille && ['pcsx2', 'rpcs3', 'azahar', 'ppsspp'].includes(m.id); };
const reprisePrete = j => reprises[j.id]?.moteur && reprises[j.id].moteur === emulateurDe(j)?.id ? reprises[j.id] : null;
async function mettreEnVeille(apres = null) {
  if (occupe || !enJeu) return;
  if (borne.demo) return borne.arreter();
  occupe = true; enPause = false; suivant = apres;
  montrerPause();
  ecranJeu.querySelector('.titre p').textContent = 'Mise en veille. Le jeu se ferme tout seul, ne touche à rien.';
  const r = await borne.veille().catch(e => ({ erreur: e.message }));
  if (!r.erreur || !enJeu) return; // la suite vient avec la fermeture du jeu
  occupe = false; suivant = null;
  if (r.pause) { enPause = true; relacher = true; infosPause = r.pause; montrerPause(); eclairer(); }
  message('Mise en veille impossible', r.erreur);
}
function changerDeJeu() {
  const joues = profil()?.joues || {};
  const l = etat.jeux.filter(j => j.id !== enJeu).sort((a, b) => (joues[b.id]?.dernier || 0) - (joues[a.id]?.dernier || 0)).slice(0, 12);
  if (!l.length) return message('Changer de jeu', "Il n'y a pas d'autre jeu dans la bibliothèque.");
  menu('Changer de jeu', '', l.map(j => [j.titre, () => lancer(j.id), sys(j.systeme).nom, '', `<span class="mini">${art(j)}</span>`]));
}
function listeTrophees() {
  const t = infosPause.trophees, l = [...t.liste].sort((a, b) => b.obtenu - a.obtenu || RANGS.indexOf(a.rang) - RANGS.indexOf(b.rang));
  ouvrir(`<div class="panneau menu liste"><h1>Trophées</h1><p>${l.filter(x => x.obtenu).length} sur ${l.length} obtenus</p>${l.map(x => `<button class="ligne ${x.obtenu ? '' : 'verrou'}"><span class="mini">${COUPES[x.rang] || COUPES.bronze}</span><span class="txt">${esc(x.cache && !x.obtenu ? 'Trophée caché' : x.nom)}<small>${esc(x.cache && !x.obtenu ? 'Continue à jouer pour le découvrir' : x.detail)}</small></span></button>`).join('')}</div>`);
}
async function captures() {
  const l = await borne.captures();
  const e = ouvrir(`<div class="panneau galerie"><h1>Captures</h1>${l.length ? `<div class="grille">${l.map((c, i) => `<button class="jeu" data-c="${i}"><span class="art"><img src="${esc(c.url)}" alt="" loading="lazy"></span><span>${esc(c.nom)}</span></button>`).join('')}</div>` : '<p>Aucune capture. Pendant un jeu, ouvre le menu pause et choisis « Capture d\'écran ».</p>'}<div class="boutons"><button class="btn" data-dossier>Ouvrir le dossier</button><button class="btn" data-fin ${l.length ? '' : 'data-depart'}>Fermer</button></div></div>`);
  e.addEventListener('click', async ev => {
    if (ev.target.closest('[data-fin]')) return fermer();
    if (ev.target.closest('[data-dossier]')) { if (ecranJeu && !borne.demo) quitterMenu(() => aller('accueil')); return siDemo(await borne.ouvrirCaptures()); }
    const c = l[ev.target.closest('[data-c]')?.dataset.c];
    if (c) { const v = ouvrir(`<button class="visionneuse" aria-label="Fermer l'image"><img src="${esc(c.url)}" alt="${esc(c.nom)}"></button>`); v.firstElementChild.onclick = () => fermer(); }
  });
}
// Dernier niveau connu ; null quand le système ne le donne pas : il ne reste alors que les touches plus et moins.
let niveauVolume = null, reglage = Promise.resolve();
function reglerVolume(sens) {
  const montrer = () => montrerReglette('volume', niveauVolume && niveauVolume.niveau, !niveauVolume ? '' : niveauVolume.muet ? 'Coupé' : `${niveauVolume.niveau} %`, niveauVolume?.muet);
  montrer();
  // L'un après l'autre : plusieurs appuis rapides s'ajoutent.
  return reglage = reglage.then(async () => {
    const v = niveauVolume, d = sens === 'zero' ? 'muet' : !sens ? undefined : v ? Math.max(0, Math.min(100, v.niveau + (sens === 'plus' ? 5 : -5))) : sens;
    const r = await borne.volume(d);
    if (sens && siDemo(r)) return;
    niveauVolume = typeof r?.niveau === 'number' ? r : null;
    montrer();
  }).catch(() => {});
}
function son() {
  const e = ouvrir(`<div class="panneau boite son"><h1>Volume du ${PC}</h1>${reglette('volume', ICONES.son, 'Volume')}<div class="boutons"><button class="btn" data-f>Terminé</button></div></div>`);
  e.querySelector('[data-f]').onclick = () => fermer();
  reglerVolume();
}
/* ---------- Lumière de la manette ---------- */
const nomLumiere = () => { const l = profil()?.luminosite; return l === undefined ? 'Par défaut' : l ? `${l} %` : 'Éteinte'; };
let envoi = Promise.resolve();
// Une seule écriture à la fois. Pendant une partie, la manette appartient à l'émulateur.
function eclairer() {
  const l = profil()?.luminosite;
  if (l === undefined || borne.demo || !navigator.hid || (enJeu && !enPause)) return envoi;
  return envoi = envoi.then(async () => {
    for (const d of await navigator.hid.getDevices()) {
      const r = Lumiere.rapport(d, Lumiere.couleur([0, 0, 1], l));
      if (!r) continue;
      try { if (!d.opened) await d.open(); await d.sendReport(r[0], r.subarray(1)); } catch (e) { console.warn('Lumière de la manette :', e.message); }
      finally { await d.close().catch(() => {}); }
    }
  }).catch(() => {});
}
// La manette vient de s'allumer : on lui laisse le temps d'être prête.
navigator.hid?.addEventListener('connect', () => setTimeout(() => { eclairer(); suivreBatterie(); }, 800));
navigator.hid?.addEventListener('disconnect', () => setTimeout(suivreBatterie, 500));
/* ---------- Batterie et test de la manette ---------- */
let charge = null, alertee = false;
// Attend un message de chaque manette PlayStation, sans rien lui envoyer : lui écrire peut changer sa façon de parler.
async function lireBatterie() {
  for (const d of await navigator.hid?.getDevices() || []) {
    if (d.vendorId !== 0x054c) continue;
    try {
      if (!d.opened) await d.open();
      const r = await new Promise(ok => {
        const lu = e => { const b = Lumiere.batterie(d, e.reportId, new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength)); if (b) finir(b); };
        const finir = b => { clearTimeout(t); d.removeEventListener('inputreport', lu); ok(b); }, t = setTimeout(() => finir(null), 600);
        d.addEventListener('inputreport', lu);
      });
      if (r) return r;
    } catch (e) { console.warn('Batterie de la manette :', e.message); } finally { await d.close().catch(() => {}); }
  }
  const x = await borne.batterieXbox().catch(() => null);
  return x === null ? null : { niveau: [5, 30, 60, 100][x], approche: true };
}
const texteBatterie = c => (c.approche ? ['Presque vide', 'Faible', 'Moyenne', 'Pleine'][[5, 30, 60, 100].indexOf(c.niveau)] : `${c.niveau} %`) + (c.charge ? ', en charge' : '');
const pile_ = c => `<svg viewBox="0 0 28 14" aria-hidden="true"><rect x="1" y="1" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M26.500 5v4" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/><rect x="4" y="4" width="${Math.max(1.5, 17 * c.niveau / 100)}" height="6" rx="1.500" fill="${c.charge ? '#6fdc97' : c.niveau <= 15 ? '#ff7a70' : 'currentColor'}"/></svg>`;
function suivreBatterie() {
  if (borne.demo || (enJeu && !enPause)) return envoi;
  return envoi = envoi.then(async () => {
    charge = await lireBatterie();
    const e = $('#batterie');
    e.hidden = !charge;
    if (charge) { e.innerHTML = `${pile_(charge)}${charge.approche ? '' : `<b>${charge.niveau} %</b>`}`; e.setAttribute('aria-label', `Manette : ${texteBatterie(charge)}`); }
    if (enPause && ecranJeu) ecranJeu.querySelector('.manette-pause')?.replaceChildren(...charge ? [Object.assign(document.createElement('span'), { innerHTML: `${pile_(charge)}Manette : ${texteBatterie(charge)}` })] : []);
    const basse = charge && !charge.charge && charge.niveau <= 15;
    if (basse && !alertee) { alertee = true; avis('Batterie de la manette faible', 'Pense à la brancher.', ICONES.manette); } else if (charge && (charge.charge || charge.niveau > 25)) alertee = false;
  }).catch(() => {});
}
const BOUTONS = [['Croix', 'A'], ['Rond', 'B'], ['Carré', 'X'], ['Triangle', 'Y'], ['L1', 'LB'], ['R1', 'RB'], ['L2', 'LT'], ['R2', 'RT'], ['Share', 'Affichage'], ['Options', 'Menu'], ['L3', 'Stick gauche'], ['R3', 'Stick droit'], ['Haut', 'Haut'], ['Bas', 'Bas'], ['Gauche', 'Gauche'], ['Droite', 'Droite'], ['PS', 'Xbox']];
function testerManette() {
  const e = ouvrir(`<div class="panneau boite essai"><h1>Test de la manette</h1><p id="t-etat" role="status"></p><div class="sticks">${['Stick gauche', 'Stick droit'].map(n => `<div><span class="rose"><i></i></span><b>${n}</b><small></small></div>`).join('')}</div><div class="touches-test"></div><p id="t-aide"></p><div class="boutons"><button class="btn" data-f data-depart>Fermer</button></div></div>`);
  e.querySelector('[data-f]').onclick = () => fermer();
  let debut = 0, tenue = 0, derive = [0, 0], vus = new Set(), affiche = '';
  // Appelée à la place de la navigation : ici, les boutons s'allument au lieu d'agir.
  e.essayer = (g, t) => {
    if (!g) { e.querySelector('#t-etat').textContent = 'Aucune manette détectée. Allume-la, puis appuie sur un bouton.'; return; }
    const sony = /054c|dualsense|dualshock|playstation/i.test(g.id), noms = BOUTONS.map(b => b[sony ? 0 : 1]);
    if (affiche !== g.id) { affiche = g.id; debut = t; derive = [0, 0]; vus = new Set(); e.querySelector('.touches-test').innerHTML = noms.slice(0, g.buttons.length).map(n => `<span>${esc(n)}</span>`).join(''); e.querySelector('#t-aide').textContent = `Pour quitter : garde ${sony ? 'Rond' : 'B'} appuyé une seconde.`; }
    const appuis = g.buttons.map(b => b.pressed || b.value > .1), s = [0, 1].map(i => Math.hypot(g.axes[i * 2] || 0, g.axes[i * 2 + 1] || 0));
    [...e.querySelectorAll('.touches-test span')].forEach((x, i) => { if (appuis[i]) vus.add(i); x.className = appuis[i] ? 'la' : vus.has(i) ? 'vu' : ''; });
    e.querySelectorAll('.sticks>div').forEach((x, i) => { x.querySelector('i').style.transform = `translate(${(g.axes[i * 2] || 0) * 42}px,${(g.axes[i * 2 + 1] || 0) * 42}px)`; x.querySelector('small').textContent = `${Math.round(s[i] * 100)} %`; });
    // Trois secondes au repos suffisent à voir un stick qui dérive ou un bouton coincé.
    const etat = e.querySelector('#t-etat');
    if (t - debut < 3000) {
      derive = derive.map((d, i) => Math.max(d, s[i]));
      if (t - debut > 700 && appuis.some(Boolean)) e.coince ??= noms[appuis.indexOf(true)];
      etat.textContent = 'Pose la manette sans y toucher...';
    } else if (!e.dit) {
      e.dit = true;
      const l = ['gauche', 'droit'].filter((_, i) => derive[i] > .18);
      etat.textContent = e.coince ? `Au repos, le bouton ${e.coince} semble appuyé. Si tu n'y touchais pas, il est coincé.` : l.length ? `Au repos, le stick ${l.join(' et le stick ')} bouge tout seul. Si tu n'y touchais pas, il dérive.` : 'Au repos, tout est normal. Essaie maintenant les boutons et les sticks.';
    }
    if (appuis[1]) { tenue ||= t; if (t - tenue > 1000) { relacher = true; fermer(); } } else tenue = 0;
  };
  e.essayer(manettePrincipale(), performance.now());
}
const manettePrincipale = () => { const l = [...(navigator.getGamepads?.() || [])].filter(x => x?.connected); return l.find(x => x.mapping === 'standard') || l[0]; };

/* ---------- Versions des émulateurs ---------- */
let versionsMoteurs = {};
// Modèle de la manette tenue, pour RPCS3 qui les distingue.
function typeManette(id = manettePrincipale()?.id || '') {
  if (/dualsense|product: 0(?:ce6|df2)/i.test(id)) return 'dualsense';
  if (/dualshock|054c.*product: 0(?:5c4|9cc|ba0)/i.test(id)) return 'dualshock4';
  return /xinput|xbox|045e/i.test(id) ? 'xinput' : null;
}
const NOMS_MANETTES = { dualsense: 'manette PS5 (DualSense)', dualshock4: 'manette PS4 (DualShock 4)', xinput: 'manette Xbox' };
const OU_REGLER = {
  rpcs3: 'En haut de la fenêtre, clique sur « Pads ».', pcsx2: 'Menu Paramètres, Manettes, puis « Port de manette 1 ». Le bouton « Association automatique » règle tout.', azahar: 'Menu Émulation, Configurer, puis Contrôles.',
  ppsspp: 'Paramètres, Commandes, puis « Réassignation des touches ».', vita3k: 'Menu Paramètres, puis Commandes.', eden: 'Menu Émulation, Configurer, puis la partie des commandes. Choisis ta manette pour le joueur 1.',
  retroarch: 'Réglages, Entrées, puis Touches du port 1.', duckstation: 'Menu Réglages, puis Manettes.', dolphin: 'En haut de la fenêtre, clique sur « Manettes ».', cemu: 'Menu Options, puis Input settings.', xemu: 'Menu Settings, puis Input.',
};
const ETATS_MANETTES = { toutes: ['Prêt', 'Accepte les manettes PS4, PS5 et Xbox.'], regle: ['Réglé', "Une manette est réglée dans l'émulateur."], aregler: ['À régler', 'Borne peut le régler pour toi.'], main: ['À régler', "Aucune manette n'est réglée. À faire dans l'émulateur."], absent: ['Jamais ouvert', 'Ouvre-le une première fois.'] };
async function configurerManettes() {
  const contenu = l => {
    const g = manettePrincipale(), nom = g && (NOMS_MANETTES[typeManette(g.id)] || 'manette'), afaire = l.filter(m => m.etat === 'aregler');
    return `<h1>Manettes et émulateurs</h1><p>${g ? `Borne voit ta ${nom}.` : 'Appuie sur un bouton de ta manette pour que Borne la voie.'}</p>
    ${afaire.length ? `<button class="btn fort" data-tout data-cle="tout" data-depart>${ICONES.manette}Tout régler automatiquement</button>` : ''}
    ${l.map(m => ligne('', m.nom, m.ouvert ? "Ouvert en ce moment. Ferme-le quand tu as fini." : `${m.consoles.slice(0, 3).join(', ')}${m.consoles.length > 3 ? '...' : ''}. ${ETATS_MANETTES[m.etat][1]}`, `<em class="${['toutes', 'regle'].includes(m.etat) ? 'ok' : ''}">${m.ouvert ? 'Ouvert' : ETATS_MANETTES[m.etat][0]}</em>`, `data-m="${m.id}" data-cle="m:${m.id}"`)).join('') || '<p>Aucun émulateur installé pour le moment.</p>'}
    <button class="btn" data-non data-cle="non">Fermer</button>`;
  };
  let l = await borne.etatManettes().catch(() => []);
  const e = ouvrir(`<div class="panneau menu liste">${contenu(l)}</div>`);
  e.redessiner = async () => {
    l = await borne.etatManettes().catch(() => l);
    const cle = document.activeElement?.dataset?.cle, ici = e.contains(document.activeElement);
    e.firstElementChild.innerHTML = contenu(l);
    if (ici || pile.at(-1) === e) ([...e.querySelectorAll('[data-cle]')].find(x => x.dataset.cle === cle) || e.querySelector('[data-m]') || e.querySelector('button')).focus();
  };
  const regler = async (ids, action) => {
    for (const id of ids) {
      const r = await borne.reglerManettes(id, action).catch(x => ({ erreur: x.message })), m = l.find(x => x.id === id);
      if (siDemo(r)) return;
      avis(r.erreur ? `${m.nom} n'a pas été réglé` : action === 'remettre' ? `Anciens réglages remis pour ${m.nom}` : `${m.nom} est réglé`, r.erreur || (action === 'remettre' ? '' : 'Pour toutes les manettes, dès le prochain jeu.'), r.erreur ? ICONES.alerte : ICONES.manette);
    }
    e.redessiner();
  };
  e.addEventListener('click', ev => {
    if (ev.target.closest('[data-non]')) return fermer();
    if (ev.target.closest('[data-tout]')) return regler(l.filter(m => m.etat === 'aregler').map(m => m.id));
    const m = l.find(x => x.id === ev.target.closest('[data-m]')?.dataset.m);
    if (!m) return;
    if (m.ouvert) return avis(`${m.nom} est déjà ouvert`, 'Ferme-le pour revenir ici.', ICONES.manette);
    menu(m.nom, m.id === 'rpcs3' ? 'Borne adapte RPCS3 à la manette PS4, PS5 ou Xbox que tu tiens, à chaque lancement.' : ETATS_MANETTES[m.etat][1], [
      ...(['pcsx2', 'azahar'].includes(m.id) && m.etat !== 'absent' ? [[m.etat === 'aregler' ? 'Régler automatiquement' : 'Refaire le réglage automatique', () => regler([m.id]), 'Touches habituelles, pour toutes les manettes']] : []),
      ...(m.modifie ? [['Remettre mes anciens réglages', () => regler([m.id], 'remettre'), 'Ceux d\'avant Borne']] : []),
      [`Ouvrir ${m.nom}`, () => message(`Ouvrir ${m.nom} ?`, `${OU_REGLER[m.id] || 'Cherche ses réglages de manette.'} Il faut la souris ou le clavier. S'il propose une mise à jour, refuse-la : elle peut rendre illisibles tes parties en veille. Ferme ensuite ${m.nom} pour revenir dans Borne.`, [['Ouvrir', async () => {
        const r = await borne.ouvrirEmulateur(m.id).catch(x => ({ erreur: x.message }));
        if (siDemo(r)) return;
        if (r.erreur) avis(`${m.nom} ne s'est pas ouvert`, r.erreur, ICONES.alerte);
        e.redessiner();
      }], ['Annuler', () => {}]]), 'Pour choisir toi-même chaque touche'],
    ]);
  });
}
borne.sur('emulateurFerme', () => pile.forEach(x => x.redessiner?.()));

// L'association se fait dans les réglages du système ; Borne dit quels boutons tenir et ouvre la bonne page.
function connecterManette() {
  const l = [['PS4', 'Tiens Share et PS, jusqu\'à ce que la barre clignote vite.'], ['PS5', 'Tiens Create et PS, jusqu\'à ce que la barre clignote vite.'], ['Xbox', 'Allume-la, puis tiens le petit bouton rond du dessus.'], ['Switch Pro', 'Tiens le petit bouton rond du dessus.']];
  const e = ouvrir(`<div class="panneau boite associer"><h1>Connecter une manette</h1><p>Déjà associée à ce ${PC} ? Appuie simplement sur son bouton PS ou Xbox.</p><p>1. Sinon, manette éteinte, mets-la en recherche :</p><dl class="faits">${l.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>
  <p>2. ${borne.mac ? 'Dans les réglages Bluetooth, choisis la manette, puis « Se connecter ».' : 'Dans Windows, choisis « Ajouter un appareil », « Bluetooth », puis la manette. Une manette PlayStation s\'appelle « Wireless Controller ».'} Il faut la souris ou le clavier pour cette étape.</p>
  <div class="boutons"><button class="btn fort" data-ok data-depart>${ICONES.bluetooth}Ouvrir le Bluetooth</button><button class="btn" data-non>Fermer</button></div></div>`, { fin: () => removeEventListener('gamepadconnected', arrivee) });
  // Le navigateur l'annonce au premier bouton appuyé sur la nouvelle manette, Borne au premier plan.
  const arrivee = () => { if (pile.at(-1) === e) fermer(); avis('Manette connectée', 'Elle est prête à jouer.', ICONES.manette); };
  addEventListener('gamepadconnected', arrivee);
  e.addEventListener('click', async ev => {
    if (ev.target.closest('[data-non]')) return fermer();
    if (!ev.target.closest('[data-ok]')) return;
    const r = await borne.bluetooth().catch(() => ({ erreur: true }));
    if (!siDemo(r) && r?.erreur) avis(`Les réglages de ${SYSTEME} ne se sont pas ouverts`, `Ouvre-les à la main, rubrique Bluetooth.`, ICONES.alerte);
  });
}
async function chercherVersions() {
  versionsMoteurs = await borne.versions().catch(() => ({})) || {};
  const l = Object.entries(versionsMoteurs).filter(([id, v]) => v.nouvelle && D.versionsVues?.[id] !== v.nouvelle);
  if (l.length && !enJeu) {
    const nom = id => etat.systemes.find(s => s.pret?.id === id)?.pret.nom || id;
    avis(l.length === 1 ? `${nom(l[0][0])} ${l[0][1].nouvelle} est disponible` : `${l.length} émulateurs ont une nouvelle version`, 'Réglages, Émulateurs', ICONES.puce);
    D.versionsVues = { ...D.versionsVues, ...Object.fromEntries(l.map(([id, v]) => [id, v.nouvelle])) }; sauver();
  }
  if (ecran === 'reglages' && !pile.length) dessiner(true);
}

function luminosite(sens) {
  const p = profil(), l = p.luminosite;
  p.luminosite = sens === 'zero' ? (l === 0 ? 50 : 0) : l === undefined ? 50 : Math.max(0, Math.min(100, l + (sens === 'plus' ? 10 : -10)));
  sauver(); eclairer(); montrerLumiere();
}
async function montrerLumiere() {
  const n = profil()?.luminosite;
  montrerReglette('luminosite', n ?? 0, nomLumiere(), n === 0);
  const l = await navigator.hid?.getDevices().catch(() => []) || [], note = $('#l-note');
  const reglable = l.some(d => Lumiere.rapport(d, [0, 0, 0]));
  if (note) note.textContent = [
    borne.demo ? "Aperçu : la lumière ne change que dans l'application." : reglable ? '' : l.some(Lumiere.estDualSense) ? 'DualSense en Bluetooth : la lumière change seulement dans les jeux PS3. Branche-la en USB pour la régler ici.' : 'Aucune manette PlayStation réglable détectée.',
    enJeu && jeu(enJeu)?.systeme === 'ps3' ? 'Pour ce jeu PS3, le réglage sera complet au prochain lancement.' : '',
  ].filter(Boolean).join(' ');
}
function alimentation() {
  const sauvegarde = enJeu ? "Ce qui n'est pas sauvegardé dans le jeu sera perdu." : 'Tes profils et tes dossiers sont déjà enregistrés.';
  const confirmer = (titre, texte, oui, f) => message(titre, texte, [['Annuler', () => {}], [oui, f]]);
  menu('Alimentation', enJeu ? jeu(enJeu).titre : '', [
    ...(enJeu ? [['Fermer le jeu', () => confirmerFermeture(), "Revenir à l'accueil de Borne"]] : []),
    ['Quitter Borne', () => confirmer('Quitter Borne ?', sauvegarde, 'Quitter', async () => siDemo(await borne.quitter())), enJeu ? 'Ferme aussi le jeu' : `Revenir à ${SYSTEME}`],
    [`Éteindre le ${PC}`, () => confirmer(`Éteindre le ${PC} ?`, `${sauvegarde} Pense aussi aux autres programmes ouverts.`, 'Éteindre', async () => siDemo(await borne.eteindre()))],
  ]);
}

// Bouton PS sans partie en cours : le même menu, par-dessus n'importe quelle fenêtre.
let ecranPS = null, venuDAilleurs = false;
async function menuPS() {
  if (ecranPS && fenetreActive) { if (pile.at(-1) === ecranPS) fermer(); else montrerPS(); return; }
  // Un choix obligatoire est affiché (premier profil, « Qui joue ? ») : Borne passe devant, sans le masquer.
  const bloque = pile.some(e => e.options.bloque);
  const ailleurs = !fenetreActive;
  occupe = true;
  if (ailleurs) await borne.devant().catch(() => {});
  occupe = false; relacher = true;
  if (enJeu || bloque) return;
  venuDAilleurs = ailleurs;
  montrerPS();
  eclairer();
}
function montrerPS() {
  const ailleurs = venuDAilleurs;
  while (pile.length) { const e = pile.pop(); e.remove(); if (e !== ecranPS) e.options.fin?.(); }
  venuDAilleurs = ailleurs;
  if (page) page.blur();
  curseur.hidden = true;
  const joues = profil()?.joues || {};
  const l = etat.jeux.filter(j => joues[j.id]?.dernier).sort((a, b) => joues[b.id].dernier - joues[a.id].dernier).slice(0, 4);
  ecranPS = ouvrir(`<div class="fige">${paysage({ titre: 'Borne', systeme: '' }, 222, true)}</div><div class="titre"><h1>${esc(profil()?.nom || 'Borne')}</h1><p>${ailleurs ? "L'autre fenêtre continue de tourner derrière ce menu." : 'Aucun jeu en cours'}</p></div>
  <div class="cartes">${ailleurs ? `<button class="carte" data-p="retour" data-depart><span class="chiffre">${ICONES.jeux}</span><span class="legende"><small>Fermer ce menu</small><b>Revenir à la fenêtre</b></span></button>` : ''}${l.map((j, i) => `<button class="carte jaquette" data-p="jeu" data-id="${esc(j.id)}" ${!ailleurs && !i ? 'data-depart' : ''}><span class="art">${illustre(j)}</span><span class="legende"><small>Reprendre à jouer</small><b>${esc(j.titre)}</b></span></button>`).join('')}</div>
  <nav class="dock" aria-label="Menu rapide">${[['accueil', ICONES.maison, 'Accueil'], ['biblio', ICONES.jeux, 'Bibliothèque'], ['web', ICONES.web, 'Navigateur'], ['captures', ICONES.photo, 'Captures'], ['son', ICONES.son, 'Son'], ['reglages', ICONES.reglages, 'Réglages'], ['profil', portrait(profil()), 'Profil'], ['alimentation', ICONES.marche, 'Alimentation']].map(([a, svg, nom], i) => `<button data-p="${a}" aria-label="${nom}" ${!ailleurs && !l.length && !i ? 'data-depart' : ''}>${svg}<span>${nom}</span></button>`).join('')}</nav>`,
  { classe: 'plein pause', fin: () => { ecranPS = null; if (venuDAilleurs) { venuDAilleurs = false; borne.derriere(); } } });
  animer(ecranPS, 'arrive');
  // Partir vers un écran de Borne : on y reste, sans revenir à l'autre fenêtre.
  const partir = suite => { venuDAilleurs = false; fermer(); suite(); };
  const menuP = { retour: () => fermer(), profil: () => pageProfil(), captures: () => captures(), son: () => son(), alimentation: () => alimentation() };
  ecranPS.onclick = e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const a = b.dataset.p;
    if (menuP[a]) return menuP[a]();
    partir(() => a === 'jeu' ? lancer(b.dataset.id) : aller(a));
  };
}
// Bouton PS : fige le jeu et ouvre le menu pause par-dessus, puis l'inverse.
async function basculerPause() {
  if (occupe) return;
  if (!enJeu) return menuPS();
  if (!ecranJeu) return;
  // Partie en pause, mais une autre fenêtre est passée devant : le menu revient, le jeu reste figé.
  if (enPause && !fenetreActive) { occupe = true; await borne.devant().catch(() => {}); occupe = false; relacher = true; return enPause && montrerPause(); }
  if (enPause) return pile.includes(ecranJeu) ? reprendre() : montrerPause();
  occupe = true;
  const r = await borne.pause().catch(() => null);
  occupe = false;
  if (!r || !enJeu) return;
  enPause = true; relacher = true; infosPause = r;
  montrerPause();
  eclairer(); suivreBatterie();
}
async function reprendre() {
  if (occupe || !enJeu) return;
  occupe = true;
  if (anime() && !borne.demo) {
    if (pile.length !== 1 || pile[0] !== ecranJeu) montrerPause();
    animer(ecranJeu, 'part');
    await new Promise(ok => setTimeout(ok, 220));
  }
  if (!enJeu) { occupe = false; return; }
  enPause = false;
  montrerPause();
  animer(ecranJeu, '_');
  await borne.reprendre().catch(() => {});
  occupe = false;
}
async function chargerReprises() { reprises = await borne.reprises().catch(() => ({})); if (ecran === 'accueil' && !pile.length) fiche(); }
borne.sur('fin', async r => {
  if (!borne.demo) reprises = await borne.reprises().catch(() => reprises);
  const id = enJeu, p = D.liste.find(x => x.id === joueur), apres = suivant;
  while (pile.length) fermer(true);
  enJeu = null; enPause = false; ecranJeu = null; suivant = null; occupe = false;
  if (id && !borne.demo && !(r.erreur && r.secondes < 10)) { if (p) { const jo = p.joues[id] ||= { secondes: 0 }; jo.dernier = Date.now(); jo.secondes += r.secondes; if (r.secondes >= 10) p.sessions = [...(p.sessions || []), { jeu: id, t: Date.now() - r.secondes * 1000, s: r.secondes }].slice(-200); } choisi = id; sauver(); }
  relacher = true;
  eclairer();
  // Ouverts pendant la pause : une fois le jeu fermé, on revient à l'accueil.
  if (ecran === 'web' || ecran === 'reglages') { page = null; curseur.hidden = true; ecran = 'accueil'; }
  dessiner(true);
  if (apres) return lancer(apres);
  if (r.erreur) message('Le jeu s\'est arrêté', r.erreur);
  else if (r.note) message('Partie en veille', r.note);
  else if (r.veille) avis('Partie mise en veille', jeu(id)?.titre, jeu(id));
});
const estInstalle = id => etat.systemes.some(s => s.prets.some(p => p.id === id));
// Les étapes pour installer un émulateur, une phrase chacune.
function guide(id) {
  const [nom, consoles, ...plus] = GUIDES[id], absent = etat.systemes.some(s => s.conseil?.id === id && s.conseil.absent);
  if (absent) return message(nom, `${nom} n'existe pas sur Mac : ${consoles} n'y est pas jouable.`);
  const etapes = [
    borne.mac ? `Ouvre le site officiel de ${nom} et télécharge la version Mac (macOS).` : `Ouvre le site officiel de ${nom} et télécharge la version Windows (x64).`,
    borne.mac ? "Ouvre le fichier téléchargé et glisse l'application dans le dossier Applications." : "Fichier .zip ou .7z : clic droit, Extraire, et mets le dossier obtenu dans « Emulateurs ». Fichier .exe d'installation : ouvre-le et laisse-toi guider.",
    ...plus, 'Reviens ici et choisis « Vérifier ». Borne le trouve toute seule.'];
  const e = ouvrir(`<div class="panneau boite guide"><h1>Installer ${nom}</h1><p>${consoles}${estInstalle(id) ? ` : déjà installé sur ce ${PC}` : ''}</p><ol>${etapes.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ol>
  <div class="boutons"><button class="btn fort" data-g="site" data-depart>${ICONES.web}Ouvrir le site</button>${borne.mac ? '' : `<button class="btn" data-g="dossier">${ICONES.dossier}Dossier Emulateurs</button>`}<button class="btn" data-g="voir">${ICONES.recharger}Vérifier</button><button class="btn" data-g="non">Fermer</button></div></div>`);
  e.addEventListener('click', async ev => {
    const a = ev.target.closest('[data-g]')?.dataset.g;
    if (a === 'non') fermer();
    if (a === 'site') siDemo(await borne.ouvrirSite(id));
    if (a === 'dossier') siDemo(await borne.ouvrirMoteurs());
    if (a === 'voir') {
      const r = await borne.analyser().catch(() => null);
      if (!r || siDemo(r)) return;
      majEtat(r);
      if (estInstalle(id)) { if (pile.at(-1) === e) fermer(); avis(`${nom} est installé`, consoles, ICONES.manette); } else avis(`${nom} n'est pas encore trouvé`, id === 'retroarch' ? 'Il faut aussi au moins un cœur.' : 'Regarde les étapes 1 et 2.', ICONES.alerte);
    }
  });
}
function moteur(id) {
  const s = sys(id), c = s.conseil;
  if (!c) return message(s.nom, s.note || '');
  const coeur = c.coeur && c.installe && !s.pret;
  const v = s.pret && versionsMoteurs[s.pret.id];
  const texte = [etat.perdus?.includes((s.pret || c).id) ? `L'emplacement enregistré pour ${s.pret?.id === 'retroarch' ? 'RetroArch' : (s.pret || c).nom} n'existe plus.` : '', s.pret ? `Utilise ${s.pret.nom}${v ? `, version ${v.version}` : ''}.${v?.nouvelle ? ` La version ${v.nouvelle} est disponible sur le site officiel. Tes sauvegardes ne changent pas, mais une partie en veille peut devenir illisible.` : ''}` : coeur ? `RetroArch est installé, mais il lui manque le cœur « ${c.coeur} ». Dans RetroArch : Menu principal, Mise à jour en ligne, Téléchargeur de cœurs.` : c.absent ? `${c.nom} n'existe pas sur Mac : cette console n'y est pas jouable.` : `Il manque ${c.nom}. S'il est déjà sur ce ${PC}, indique où il se trouve.`, s.note].filter(Boolean).join(' ');
  menu(s.nom, texte, [
    ...(GUIDES[c.id] ? [[`Comment installer ${c.nom}`, () => guide(c.id), 'Les étapes, une par une']] : []),
    [`Indiquer où se trouve ${c.nom}`, async () => { const ch = await viaManette(`Où se trouve ${c.nom} ?`, 'programme'); if (ch !== null) { const r = await borne.choisirMoteur(c.id, ch); majEtat(r, 'Émulateur enregistré'); if (r?.sansCoeur) message("Ce RetroArch n'a aucun cœur", "Il ne peut lancer aucun jeu tout seul. Borne se sert d'un autre RetroArch du PC s'il a les cœurs. Sinon, télécharge-les dans RetroArch : Menu principal, Mise à jour en ligne, Téléchargeur de cœurs."); } }],
    [`Ouvrir le site de ${c.nom}`, async () => siDemo(await borne.ouvrirSite(c.id))],
    ['Vérifier à nouveau', async () => majEtat(await borne.analyser(), 'Vérification terminée')],
  ]);
}
function majEtat(r, texte) {
  if (!r || siDemo(r)) return;
  etat = { ...etat, ...r }; dessiner(true); chercherJaquettes();
  if (texte) avis(texte);
}
function ajouter() {
  menu('Ajouter des jeux', 'Pour quelle console ?', [...etat.systemes].sort((a, b) => (b.id === 'ps3') - (a.id === 'ps3')).map(s => [s.nom, () => s.installes ? message(`Jeux ${s.nom}`, s.note) : menu(s.nom, 'Les fichiers restent où ils sont.', [
    ['Choisir des fichiers', () => ajouterDepuis(s, 'fichiers'), 'Une ou plusieurs ISO'],
    ['Choisir un dossier', () => ajouterDepuis(s, 'dossier'), 'Tous les jeux du dossier']])]));
}
async function ajouterDepuis(s, mode) {
  const chemin = await viaManette(`${mode === 'dossier' ? 'Dossier de jeux' : 'Jeu'} ${s.nom}`, 'jeux', s.id, mode === 'dossier');
  if (chemin === null) return;
  const r = await borne.ajouterJeux(s.id, mode, chemin);
  majEtat(r, r && !r.demo && (r.ajoutes ? `${r.ajoutes} jeu${r.ajoutes > 1 ? 'x ajoutés' : ' ajouté'}` : 'Aucun nouveau jeu trouvé à cet endroit'));
}
async function chercher() { const t = await saisir('Rechercher un jeu', ''); if (t) { recherche = t; aller('biblio', 'cherche'); } }

const ACTIONS = {
  aller: b => aller(b.dataset.v), filtre: b => { filtre = b.dataset.f; dessiner(true); },
  lancer: b => lancer(b.dataset.id), options: b => options(b.dataset.id), optionsDossier: b => optionsDossier(b.dataset.id), remplir: b => remplir(b.dataset.id),
  tuile: () => ouvrirTuile(), chercher, ajouter, reglages: () => aller('reglages'), profils: () => quiJoue(),
  moteur: b => moteur(b.dataset.id), ouvrirJeux: async () => siDemo(await borne.ouvrirJeux()),
  analyser: async () => majEtat(await borne.analyser(), 'Bibliothèque à jour'),
  retirer: async b => majEtat(await borne.retirerSource(b.dataset.id), 'Emplacement retiré, les fichiers sont intacts'),
  pleinEcran: async () => { etat.pleinEcran = !etat.pleinEcran; await borne.pleinEcran(etat.pleinEcran); dessiner(true); },
  luminosite: b => luminosite(b.dataset.v), testerManette: () => testerManette(), bluetooth: () => connecterManette(), manettes: () => configurerManettes(), guide: b => guide(b.dataset.id), son: () => son(), gererProfil: () => pageProfil(), activite: () => activite(),
  performances: async b => { Object.assign(etat, await borne.performances(b.dataset.v)); dessiner(true); },
  demarrage: async () => { etat.demarrage = await borne.demarrage(!etat.demarrage); dessiner(true); },
  permission: async () => { etat.capturesPermises = await borne.autoriserCaptures(true).catch(() => false); if (!etat.capturesPermises) message('Autoriser les captures', "Dans la fenêtre qui s'est ouverte, active Borne, puis quitte et rouvre Borne."); dessiner(true); },
  rubrique: b => { montrerRubrique(b); vue.querySelector('.choix button')?.focus(); },
  sons: () => { const p = profil(); p.sons = p.sons === false; sauver(); dessiner(true); },
  musique: b => { profil().musique = +b.dataset.v; sauver(); rythme(); dessiner(true); },
  ouverture: b => { D.ouverture = b.dataset.v; sauver(); dessiner(true); },
  volume: b => reglerVolume(b.dataset.v),
  modifierProfil: () => modifierProfil(), creerProfil: () => creerProfil(), prendreProfil: b => (b.dataset.id === D.actif ? pageProfil() : prendreProfil(b.dataset.id)),
  theme: b => { const p = profil(); if (b.dataset.v) p.theme = b.dataset.v; else delete p.theme; sauver(); dessiner(true); }, maj: () => chercherMaj(true),
  vibrations: () => { const p = profil(); p.vibrations = p.vibrations === false; sauver(); dessiner(true); },
  fond: () => choisirFond(),
  jaquettes: () => { avis('Recherche des images', '', ICONES.photo); chercherJaquettes(true); },
  conseils: () => { const p = profil(); p.conseils = !p.conseils; sauver(); dessiner(true); },
  animations: () => { const p = profil(); p.animations = !anime(); sauver(); dessiner(true); },
  effacer: () => message('Effacer les données du navigateur ?', 'Tu seras déconnecté des sites.', [['Annuler', () => {}], ['Effacer', async () => { if (!siDemo(await borne.effacerNavigation())) avis('Données effacées'); }]]),
  quitter: () => alimentation(), alimentation: () => alimentation(), captures: () => captures(), retourJeu: () => montrerPause(),
  wRetour: () => page.canGoBack() && page.goBack(), wRecharger: () => page.reload(), wMaison: () => naviguer(DDG), wFermer: () => aller('accueil'),
};
function ouvrirTuile() {
  if (jeu(choisi)) lancer(choisi);
  else if (choisi === 'nouveau') nouveauDossier();
  else if (choisi === 'web') aller('web');
  else if (choisi === 'biblio') aller('biblio', 'tous');
  else ouvrirDossier(choisi.slice(2));
}
document.addEventListener('click', e => { if (e.target.closest('button')) bruit('valide'); }, true);
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tuile]');
  if (t) { if (t.dataset.tuile === choisi && !t.clicFocus) ouvrirTuile(); t.clicFocus = false; return; }
  const b = e.target.closest('[data-a]');
  if (b?.dataset.a) ACTIONS[b.dataset.a](b);
});
vue.addEventListener('pointerdown', e => { const t = e.target.closest('[data-tuile]'); if (t) t.clicFocus = t.dataset.tuile !== choisi; });
vue.addEventListener('focusin', e => {
  const c = e.target.closest('[data-r]');
  if (c) montrerRubrique(c);
  const t = e.target.closest('[data-tuile]');
  if (t && t.dataset.tuile !== choisi) { vue.querySelector('.choisie')?.classList.remove('choisie'); t.classList.add('choisie'); choisi = t.dataset.tuile; fiche(); animer($('#fiche'), 'change'); }
  if (t) t.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  const j = e.target.closest('.jeu');
  if (j) decor(jeu(j.dataset.id));
});

/* ---------- Déplacements ---------- */
function deplacer(dx, dy) {
  const d = document.activeElement;
  viser(dx, dy);
  if (document.activeElement !== d) bruit('bouge');
}
function viser(dx, dy) {
  const racine = pile.at(-1) || document;
  const actif = document.activeElement;
  let cibles = [...racine.querySelectorAll('button,input,a[href]')].filter(e => e.offsetParent && e !== actif);
  if (!actif || actif === document.body || !racine.contains(actif)) return cibles[0]?.focus();
  // Depuis l'accueil : bas mène au bouton Jouer, haut ramène à la tuile choisie.
  if (racine === document && ecran === 'accueil') {
    if (dy > 0 && actif.dataset.tuile) return vue.querySelector('#fiche .btn')?.focus();
    if (dy < 0 && actif.closest('#fiche')) return vue.querySelector('.choisie')?.focus();
    if (dy > 0 && actif.closest('header')) return (vue.querySelector('.choisie') || vue.querySelector('button'))?.focus();
  }
  if (racine === document && ecran === 'biblio' && dy > 0 && actif.closest('header')) return $('#filtres [aria-pressed=true]')?.focus();
  // Réglages : haut et bas restent dans leur colonne, gauche et droite passent de l'une à l'autre.
  if (racine === document && ecran === 'reglages') {
    const colonne = actif.closest('.rubriques,.choix');
    // Boutons côte à côte : gauche et droite passent d'abord de l'un à l'autre.
    const voisins = dx && colonne?.matches('.choix') && actif.closest('.rang,.boutons,.rangee-profils,.cases');
    const suite = voisins ? [...voisins.querySelectorAll('button')] : [], voisin = suite[suite.indexOf(actif) + dx];
    if (voisin && Math.abs(voisin.getBoundingClientRect().top - actif.getBoundingClientRect().top) < actif.offsetHeight / 2) return voisin.focus();
    if (voisin && dx > 0) return;
    if (dy > 0 && !colonne || dx < 0 && colonne?.matches('.choix')) return vue.querySelector('.rubriques [aria-current]')?.focus();
    if (dx > 0 && colonne?.matches('.rubriques')) return vue.querySelector('.choix button')?.focus();
    if (colonne) cibles = cibles.filter(e => colonne.contains(e) || dy < 0 && e.closest('header'));
    // Dernière rangée de cases incomplète : on y descend quand même, sans sauter au groupe suivant.
    const cases = dy && actif.closest('.cases'), haut = e => Math.round(e.getBoundingClientRect().top);
    const suivantes = cases ? [...cases.children].filter(e => (haut(e) - haut(actif)) * dy > actif.offsetHeight / 2) : [];
    if (suivantes.length) cibles = suivantes;
  }
  const a = actif.getBoundingClientRect();
  let mieux, score = Infinity;
  for (const e of cibles) {
    const b = e.getBoundingClientRect();
    const avance = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom);
    if (avance < -4) continue;
    const ecart = dx ? Math.max(0, b.top - a.bottom + 6, a.top - b.bottom + 6) : Math.max(0, b.left - a.right, a.left - b.right);
    if (dx && ecart > 0) continue;
    const centre = dx ? Math.abs(b.top + b.bottom - a.top - a.bottom) / 2 : Math.abs(b.left + b.right - a.left - a.right) / 2;
    const s = Math.max(0, avance) + ecart * 3 + centre * .3;
    if (s < score) { score = s; mieux = e; }
  }
  if (mieux) { mieux.focus({ preventScroll: true }); mieux.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
function onglet(n) {
  if (pile.length || ecran === 'reglages') return;
  if (ecran === 'biblio') { const l = filtres().map(f => f[0]); filtre = l[(l.indexOf(filtre) + n + l.length) % l.length]; return dessiner(); }
  const v = ['accueil', 'biblio', 'web']; aller(v[(v.indexOf(ecran) + n + 3) % 3]);
}
const idActif = () => { const e = document.activeElement; return e?.dataset.id && jeu(e.dataset.id) ? e.dataset.id : ecran === 'accueil' && jeu(choisi) ? choisi : null; };
function retour() { if (ecran !== 'web' || pile.length) bruit('retour'); if (enPause && pile.length === 1 && pile[0] === ecranJeu) reprendre(); else if (pile.length) fermer(); else if (ecran === 'reglages' && document.activeElement?.closest('.choix')) vue.querySelector('.rubriques [aria-current]').focus(); else if (ecran !== 'accueil') aller('accueil'); else vue.querySelector('.choisie')?.focus(); }
function menuJeu() { const id = idActif(); if (id) options(id); else if (ecran === 'accueil' && choisi?.startsWith('d:')) optionsDossier(choisi.slice(2)); }

addEventListener('keydown', e => {
  if (manette) { manette = null; curseur.hidden = true; aide(); }
  const champ = e.target.tagName === 'INPUT', k = e.key;
  if (k === 'F11') { e.preventDefault(); return ACTIONS.pleinEcran(); }
  if (k === 'F10' && ecran === 'web') { e.preventDefault(); return aller('accueil'); }
  const f = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  if (f && !(champ && f[0])) { e.preventDefault(); return deplacer(...f); }
  if (k === 'Escape') { e.preventDefault(); return retour(); }
  const l = k.toLowerCase();
  if (champ || e.ctrlKey || e.metaKey || e.altKey) return;
  if (pile.length) { if (pile.at(-1).options.dossier) { if (l === 'm') menuJeu(); else if (l === 'f' && idActif()) favori(idActif()); } return; }
  if (l === 'q' || k === 'PageUp') onglet(-1); else if (l === 'e' || k === 'PageDown') onglet(1);
  else if (l === 'f') { const id = idActif(); if (id) favori(id); } else if (l === 'm') menuJeu(); else if (l === 'y' || k === '/') { e.preventDefault(); chercher(); }
});
borne.sur('pleinEcran', () => ACTIONS.pleinEcran());
borne.sur('focus', v => { fenetreActive = v; relacher = true; rythme(); });
borne.sur('navigateur', a => { if (ecran === 'web') { if (a === 'fermer') aller('accueil'); else { $('#adresse').focus(); $('#adresse').select(); } } });

addEventListener('mousemove', e => { if (e.movementX || e.movementY) document.body.classList.remove('manette'); });

/* ---------- Manette ---------- */
let relacher = true, avantPs = false, avant = [], tenu = null, tenuDepuis = 0, dernierRepete = 0, dernierT = 0;
function bouton(i) {
  const h = pile.at(-1);
  if (ecran === 'web' && !h && !borne.demo) return ({ 0: cliquer, 1: () => page.canGoBack() ? page.goBack() : aller('accueil'), 2: saisirAdresse, 3: ecrirePage, 9: () => aller('accueil') })[i]?.();
  if (i === 0) document.activeElement?.click();
  else if (i === 1) retour();
  else if (h?.options.dossier) { if (i === 9) menuJeu(); else if (i === 2 && idActif()) favori(idActif()); }
  else if (h) { if (i === 2) h.effacer?.(); if (i === 9) h.valider?.(); }
  else if (i === 2) { const id = idActif(); if (id) favori(id); } else if (i === 3) chercher(); else if (i === 9) menuJeu();
  else if (i === 4) onglet(-1); else if (i === 5) onglet(1);
}
function lireManette(t) {
  const dt = Math.min(50, t - dernierT); dernierT = t;
  const pads = [...(navigator.getGamepads?.() || [])].filter(x => x?.connected);
  const ps = pads.some(x => x.buttons[16]?.pressed);
  if (ps && !avantPs) basculerPause();
  avantPs = ps;
  const g = pads.find(x => x.mapping === 'standard') || pads[0];
  if (pile.at(-1)?.essayer) { avant = g ? g.buttons.map(x => x.pressed) : []; return pile.at(-1).essayer(g, t); }
  if (!g) return;
  const b = g.buttons.map(x => x.pressed), ax = g.axes.map(v => Math.abs(v) < .18 ? 0 : v);
  const repos = !b.some(Boolean) && !ax.slice(0, 2).some(v => Math.abs(v) > .5);
  if (relacher) { if (repos) relacher = false; avant = b; return; }
  if (enJeu ? !enPause && !borne.demo : !fenetreActive) { avant = b; return; }
  if (!repos && !manette) { manette = /054c|dualsense|dualshock|playstation/i.test(g.id) ? 'sony' : 'xbox'; curseur.hidden = ecran !== 'web' || pile.length > 0 || !!borne.demo; aide(); }
  b.forEach((v, i) => { if (v && !avant[i] && (i < 12 || i > 15)) bouton(i); });
  avant = b;
  if (ecran === 'web' && !pile.length && !borne.demo) {
    const vx = (ax[0] || 0) + (b[15] ? .6 : 0) - (b[14] ? .6 : 0), vy = (ax[1] || 0) + (b[13] ? .6 : 0) - (b[12] ? .6 : 0);
    if (vx || vy) { souris.x = Math.min(innerWidth - 4, Math.max(4, souris.x + vx * Math.abs(vx) * dt * 1.3)); souris.y = Math.min(innerHeight - 4, Math.max(4, souris.y + vy * Math.abs(vy) * dt * 1.3)); bougerCurseur(); const p = dansPage(); if (p.dedans) page.sendInputEvent({ type: 'mouseMove', x: p.x, y: p.y }); }
    if (ax[3]) { const p = dansPage(); page.sendInputEvent({ type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: -ax[3] * dt * 1.6, canScroll: true }); }
    return;
  }
  const d = b[14] || ax[0] < -.5 ? [-1, 0] : b[15] || ax[0] > .5 ? [1, 0] : b[12] || ax[1] < -.5 ? [0, -1] : b[13] || ax[1] > .5 ? [0, 1] : null;
  if (!d) { tenu = null; return; }
  if (String(d) !== tenu) { tenu = String(d); tenuDepuis = dernierRepete = t; deplacer(...d); } else if (t - tenuDepuis > 380 && t - dernierRepete > 95) { dernierRepete = t; deplacer(...d); }
}
// Un minuteur, et non requestAnimationFrame : il doit tourner aussi quand un jeu couvre la fenêtre.
// En jeu ou derrière une autre fenêtre, seul le bouton PS compte : la manette est lue moins souvent.
(function suivre() { lireManette(performance.now()); setTimeout(suivre, (enJeu ? !enPause && !borne.demo : !fenetreActive) ? 40 : 16); })();

const horloge = () => { const h = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); if ($('#heure').textContent !== h) $('#heure').textContent = h; };
horloge(); setInterval(horloge, 5000);
aller('accueil');
eclairer(); chercherJaquettes(); chercherMaj().then(() => setTimeout(chercherVersions, 6000)); setTimeout(suivreBatterie, 2000); setInterval(suivreBatterie, 60000);
if (!D.liste.length) creerProfil(); else if (D.liste.length > 1 && !borne.demo && D.ouverture !== 'moi') quiJoue(true);
})();
