// Double instantané d'un fichier, qui ne prend pas de place tant qu'il n'est pas modifié. Échoue si le disque ne sait pas le faire :
// jamais de vraie copie, un jeu peut peser plusieurs gigaoctets.
const fs = require('node:fs');
let clonefile = null;

module.exports = (de, vers) => {
  // Node ne sait pas le demander sur Mac (ENOSYS) : on appelle macOS directement.
  if (process.platform !== 'darwin') return fs.copyFileSync(de, vers, fs.constants.COPYFILE_FICLONE_FORCE);
  if (!clonefile) {
    const koffi = require(require.resolve('koffi', { paths: [global.borneBase || __dirname] }));
    clonefile = koffi.load('/usr/lib/libSystem.B.dylib').func('int clonefile(const char *de, const char *vers, uint32 options)');
  }
  if (clonefile(de, vers, 0) !== 0) throw new Error(`Ce disque ne permet pas de double instantané : ${de}`);
};
