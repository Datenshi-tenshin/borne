<img src="ui/logo.svg" width="120" alt="Logo de Borne">

# Borne

Une interface de console pour tes émulateurs, pilotable à la manette, au clavier ou à la souris.

## Démarrer
1. Décompresse le dossier où tu veux, puis lance `Borne.exe`. L'application s'ouvre en plein écran (F11 pour en sortir).
2. Crée ton profil.
3. Réglages > Émulateurs > PlayStation 3 : indique où se trouve ton `rpcs3.exe`.
4. Ajouter des jeux > PlayStation 3 : choisis tes ISO. Elles restent à leur place.

Windows peut afficher un avertissement au premier lancement, car le programme n'est pas signé.

## Sur Mac
Dans le Terminal : `curl -fsSL https://raw.githubusercontent.com/Datenshi-tenshin/borne/mac-installation/installer-mac.sh | bash`. Borne s'installe dans Applications (Mac Intel et Apple Silicon, macOS 13 au minimum).
- Les données sont dans `~/Borne`, et non dans Documents, qui est souvent envoyé dans iCloud.
- Les émulateurs du dossier Applications sont trouvés tout seuls. Xenia (Xbox 360) n'existe pas sur Mac.
- Captures et image du jeu dans le menu pause : Réglages, Captures et navigateur, « Autoriser les captures ».
- Mise en veille : PCSX2 seulement, et elle demande, comme les réglages d'image par jeu, une version récente de PCSX2 (l'option `-gamecfg`, absente de la 2.8.2).
- Jeux DS : Borne ouvre chaque jeu avec le cœur RetroArch où se trouve ta partie la plus récente (melonDS, NooDS, DeSmuME). Options du jeu, « Émulateur », pour en choisir un autre.
- Les mises à jour sont les mêmes que sous Windows.

## Où sont mes données ?
Dans `Documents\Borne` (`~/Borne` sur Mac), en fichiers texte modifiables :
- `Jeux\<console>` : dossiers analysés automatiquement
- `Emulateurs` : les émulateurs portables déposés ici sont trouvés tout seuls
- `config.json`, `profils.json`, `dernier-lancement.log`

## Profils et images
5 profils au maximum, avec un nom, un symbole, une couleur ou une image personnalisée (photo du PC, image d'un jeu, capture).
Images des jeux : PS3 et 3DS lues dans le jeu, puis jaquettes cherchées par titre dans la collection libretro-thumbnails (GitHub). Options d'un jeu, « Changer l'image » pour la remplacer. Une image du même nom, à côté du jeu, marche aussi.

## Fond d'écran
Réglages, Écran et affichage, Fond d'écran : six fonds animés et leur couleur, une image, une vidéo (MP4, WebM, 500 Mo au plus) ou une capture. Chaque profil a le sien. Il s'affiche partout sauf sur un jeu, qui montre toujours son propre fond. L'animation s'arrête pendant un jeu et quand Borne n'est pas devant.

## Ambiance et thèmes
Réglages, Son : sons des menus et musique d'accueil, fabriqués par Borne. La musique s'arrête en jeu, sur le web et derrière une autre fenêtre.
Réglages, Écran et affichage, Couleur du thème : sept couleurs, ou automatique.
Le volume de l'ordinateur se règle dans Réglages, Son, et dans le menu du bouton PS (`src/volume.js` : Core Audio sous Windows, AppleScript sur Mac).

## Mises à jour
Réglages, Système. Borne regarde à chaque ouverture la branche `maj` de ce dépôt, vérifie le fichier et redémarre dessus. Les mises à jour sont dans `Documents\Borne\maj` : supprimer ce dossier ramène la version d'origine. Une mise à jour qui ne démarre pas deux fois de suite est ignorée.
`outils/publier.sh` prépare et envoie une version (sans changement du moteur Electron).

## Manette
A valider, B retour, X favori, Y rechercher, Menu options, LB/RB changer d'onglet.
Navigateur : stick gauche pour le curseur, stick droit pour défiler, A cliquer, Y écrire, X adresse, Menu quitter.
Dans un jeu : bouton PS (ou Guide) pour figer le jeu et ouvrir le menu pause (reprendre, trophées, captures, accueil, navigateur, alimentation ; le logo du jeu ouvre sa fiche et permet de le fermer), encore PS pour reprendre.
Sans jeu lancé par Borne, le bouton PS affiche le menu par-dessus n'importe quelle fenêtre ; encore PS pour y revenir. Borne doit être ouverte (même réduite).
Vibrations : Réglages, Manette. Coupe celles de RPCS3 et de RetroArch au prochain lancement du jeu.
Luminosité : Réglages, Manette. Fonctionne avec la DualShock 4 (USB et Bluetooth) et la DualSense en USB. Dans les jeux PS3, le réglage passe par le profil « Borne » de RPCS3.

Connexion : Réglages, Manette, « Connecter une manette en Bluetooth » rappelle les boutons à tenir et ouvre les réglages Bluetooth de Windows ou de macOS.

Manettes des émulateurs : Réglages, Manette, « Configurer les manettes des émulateurs ». Borne montre l'état de chacun, règle PCSX2 et Azahar pour toutes les manettes (retour en arrière possible) et ouvre les autres sur demande (`src/manettes.js`). RPCS3 s'adapte à chaque lancement à la manette PS4, PS5 ou Xbox tenue, sans toucher à ses réglages.

Batterie : en haut de l'écran et dans le menu pause (manettes PlayStation, et Xbox sans fil). En Bluetooth, elle s'affiche quand la manette l'envoie. Réglages, Manette, « Tester la manette » : boutons, sticks et dérive au repos.

## Installer un émulateur
Réglages, Émulateurs, « Comment installer » : une case par émulateur, avec les étapes, son site officiel et le dossier où le mettre (`ui/guides.js`).

## Émulateurs à jour
Une fois par jour, Borne regarde sur GitHub si PPSSPP, PCSX2, RPCS3, Azahar ou Vita3K a une nouvelle version, et le dit dans Réglages, Émulateurs. Elle n'installe rien. Ceux qui publient plusieurs fois par jour ne sont signalés qu'après un vrai retard.

## Profils
Un jeu n'est que dans un dossier à la fois. Modifier, Personnaliser change le nom, la couverture (ses jeux, un symbole ou une image), la couleur et l'ordre des jeux ; Modifier, Déplacer sur l'accueil change la place du dossier. Un jeu rangé dans un dossier quitte l'accueil : le dossier s'y ouvre dans une fenêtre. La bibliothèque montre toujours tous les jeux, classés par console, sans les dossiers.

Chaque profil a sa page : temps de jeu, derniers jeux, favoris. Réglages, Profils : ouvrir Borne sur « Qui joue ? » ou sur le dernier profil.

Chaque profil a ses favoris, dossiers, temps de jeu, réglages, fond d'écran, captures, connexions du navigateur, sauvegardes et trophées.
Le premier profil est le principal : il garde les sauvegardes d'origine des émulateurs et ne peut pas être supprimé. Les autres commencent à zéro.
Sauvegardes séparées pour RPCS3 (un utilisateur PS3 par profil), PCSX2, PPSSPP, Azahar, Vita3K, Eden et RetroArch. Avec les autres émulateurs, elles restent communes. Un émulateur ouvert sans passer par Borne montre celles du profil principal.

## Sauvegardes et image par jeu
Options d'un jeu, Sauvegardes : une copie est faite après chaque partie qui a changé quelque chose (10 par jeu et par profil), avec retour en arrière. PS3, PS2, PSP, 3DS, Switch, PS Vita et RetroArch.
Options d'un jeu, Réglages d'image : résolution, format et fluidité pour RPCS3, PCSX2, PPSSPP, Azahar et RetroArch, propres au profil. « Réglages d'image conseillés » (Réglages, Écran et affichage) affine tous les jeux PS2 (4 fois) et PS3 (1440p), sauf ceux que tu as réglés toi-même.
Fonds des jeux : image du jeu PS3, sinon illustration Steam, écran-titre ou jaquette de libretro-thumbnails. « Changer le fond » dans les options du jeu.
Switch : Eden, avec les clés et le firmware de sa propre console. Pas de réglages d'image par jeu pour Eden.
PS Vita : Vita3K, avec le logiciel système de la console. Un jeu s'installe dans Vita3K (un .pkg demande la licence de ta propre console), puis il apparaît dans Borne.
Réglages, Système : ouvrir Borne avec Windows.

## Mise en veille
Bouton PS, Fermer le jeu, « Mettre en veille » : l'émulateur garde la partie telle quelle, puis « Reprendre » sur l'accueil la rouvre au même endroit. Une partie en veille par jeu et par profil, dans `Documents\Borne\Sauvegardes\reprises`.
Fonctionne avec PCSX2, RPCS3, PPSSPP et Azahar. Impossible avec Eden, pas encore prévu pour les autres. Sur PS3, réponds d'abord aux questions affichées par la console (Oui ou Non) : elles disparaissent à la reprise et le jeu peut rester bloqué. Elle ne remplace pas les sauvegardes du jeu : après une mise à jour de l'émulateur, elle peut devenir illisible (« Démarrer normalement » dans les options du jeu).

## Ajouter une console
`src/systemes.json` décrit les consoles, `src/applications.json` les émulateurs et leur commande de lancement.

## Développer
`npm install`, `npm start`, `npm test`, `npm run windows`, `npm run mac`. `outils/publier-mac.sh` refait l'installateur Mac, seulement quand Electron ou koffi change. Aucun jeu, BIOS ni émulateur n'est fourni.
