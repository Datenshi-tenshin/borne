// Comment installer chaque émulateur : ce qui lui est propre. Les étapes communes sont dans app.js.
const GUIDES = {
  pcsx2: ['PCSX2', 'PlayStation 2', "Ouvre-le une fois : un assistant te guide. Il demande le BIOS, à copier depuis ta propre PS2."],
  rpcs3: ['RPCS3', 'PlayStation 3', "Télécharge le logiciel système PS3 sur playstation.com. Dans RPCS3, choisis File, puis Install Firmware.", "S'il ne s'ouvre pas, installe « Visual C++ Redistributable », sur le site de Microsoft."],
  duckstation: ['DuckStation', 'PlayStation', 'Ouvre-le une fois. Il demande le BIOS, à copier depuis ta propre PlayStation.'],
  ppsspp: ['PPSSPP', 'PSP', "Rien d'autre à ajouter : il marche tout de suite."],
  vita3k: ['Vita3K', 'PS Vita', "Télécharge le logiciel système PS Vita sur playstation.com. Dans Vita3K, menu Fichier, « Installer un Firmware », puis fais pareil avec le pack de polices.", "Les jeux s'installent aussi dans Vita3K, avec leur licence."],
  azahar: ['Azahar', 'Nintendo 3DS', "Rien d'autre à ajouter. Les jeux doivent venir de ta propre console, déjà déchiffrés."],
  eden: ['Eden', 'Nintendo Switch', 'Ouvre-le, puis menu Outils : installe les clés, puis le firmware, tirés de ta propre console.'],
  dolphin: ['Dolphin', 'GameCube et Wii', "Rien d'autre à ajouter : il marche tout de suite."],
  cemu: ['Cemu', 'Wii U', "Ouvre-le une fois et garde le dossier proposé. Un jeu encore chiffré a besoin de sa clé, tirée de ta propre console."],
  retroarch: ['RetroArch', 'Nintendo, Sega, arcade...', 'Ouvre-le : Menu principal, Mise à jour en ligne, Téléchargeur de cœurs. Prends un cœur par console.', 'Nestopia pour la NES, Snes9x pour la Super Nintendo, Mupen64Plus-Next pour la N64, mGBA pour la Game Boy, melonDS DS pour la DS, Genesis Plus GX pour la Mega Drive.'],
  xemu: ['xemu', 'Xbox', 'Ouvre-le, puis Settings, System. Il demande deux fichiers de ta propre Xbox (MCPX et BIOS) et une image de disque dur, proposée sur son site.'],
  xenia: ['Xenia', 'Xbox 360', "Prends la version Canary. Rien d'autre à ajouter."],
};
