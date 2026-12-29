// Dossier de Borne. Sur Mac, dans le dossier personnel : Documents y est souvent envoyé dans iCloud, jeux compris.
const { app } = require('electron');
const path = require('node:path');

module.exports = process.env.BORNE_DOSSIER || path.join(app.getPath(process.platform === 'darwin' ? 'home' : 'documents'), 'Borne');
