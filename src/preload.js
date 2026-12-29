const { contextBridge, ipcRenderer } = require('electron');
const api = {};
for (const c of ['etat', 'analyser', 'profils', 'lancer', 'arreter', 'veille', 'reprises', 'versions', 'batterieXbox', 'pause', 'reprendre', 'ouvrirJeux', 'montrer', 'ajouterJeux', 'retirerSource', 'ouvrirSite', 'choisirMoteur', 'pleinEcran', 'effacerNavigation', 'quitter', 'eteindre', 'volume', 'captures', 'enregistrerCapture', 'ouvrirCaptures', 'auDessus', 'devant', 'derriere', 'chercherJaquettes', 'imageJeu', 'choisirPhoto', 'lirePhoto', 'choisirFond', 'copies', 'remettre', 'explorer', 'demarrage', 'fondJeu', 'maj', 'installerMaj']) {
  api[c] = (...a) => ipcRenderer.invoke(c, ...a);
}
api.sur = (canal, f) => { if (['fin', 'focus', 'navigateur', 'jaquette'].includes(canal)) ipcRenderer.on(canal, (_, d) => f(d)); };
contextBridge.exposeInMainWorld('borne', api);
