const { contextBridge, ipcRenderer } = require('electron');
const api = { mac: process.platform === 'darwin' };
for (const c of ['etat', 'performances', 'analyser', 'profils', 'lancer', 'arreter', 'veille', 'reprises', 'versions', 'batterieXbox', 'pause', 'reprendre', 'ouvrirJeux', 'montrer', 'ajouterJeux', 'retirerSource', 'ouvrirSite', 'choisirMoteur', 'pleinEcran', 'effacerNavigation', 'quitter', 'eteindre', 'volume', 'captures', 'enregistrerCapture', 'ouvrirCaptures', 'auDessus', 'devant', 'derriere', 'chercherJaquettes', 'imageJeu', 'choisirPhoto', 'lirePhoto', 'choisirFond', 'copies', 'remettre', 'explorer', 'demarrage', 'fondJeu', 'maj', 'installerMaj', 'autoriserCaptures', 'moteurJeu', 'bluetooth', 'etatManettes', 'reglerManettes', 'ouvrirEmulateur', 'ouvrirMoteurs']) {
  api[c] = (...a) => ipcRenderer.invoke(c, ...a);
}
api.sur = (canal, f) => { if (['fin', 'focus', 'navigateur', 'jaquette', 'pleinEcran', 'emulateurFerme'].includes(canal)) ipcRenderer.on(canal, (_, d) => f(d)); };
contextBridge.exposeInMainWorld('borne', api);
