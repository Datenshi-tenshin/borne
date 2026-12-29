#!/bin/bash
# Prépare l'installateur Mac et l'envoie sur la branche « mac-installation ». À refaire seulement si le moteur Electron ou koffi change :
# les autres versions passent par publier.sh, comme sous Windows.
set -euo pipefail
cd "$(dirname "$0")/.."
npm test >/dev/null
koffi=$(node -p "require('./package.json').dependencies.koffi")
npm install --no-save --force "@koromix/koffi-darwin-x64@$koffi" "@koromix/koffi-darwin-arm64@$koffi" >/dev/null
npm run mac >/dev/null
v=$(node -p "require('./package.json').version"); e=$(node -p "require('./node_modules/electron/package.json').version")
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
for a in x64 arm64; do
  # Le moteur n'est pas joint : l'installateur le prend sur le site d'Electron.
  tar -czf "$d/borne-mac-$a.tar.gz" --owner=0 --group=0 --exclude="Borne.app/Contents/Frameworks/Electron Framework.framework" -C "dist/Borne-darwin-$a" Borne.app
  echo "$v $(sha256sum "$d/borne-mac-$a.tar.gz" | cut -d' ' -f1) $e $(node -p "require('./node_modules/electron/checksums.json')['electron-v$e-darwin-$a.zip']")" > "$d/borne-mac-$a.txt"
done
cp outils/installer-mac.sh "$d/"
if [ "${1:-}" = --essai ]; then cp "$d"/* "${2:?dossier}"; exit; fi
export GIT_INDEX_FILE="$d/index"
for f in installer-mac.sh borne-mac-{x64,arm64}.{tar.gz,txt}; do git update-index --add --cacheinfo "100644,$(git hash-object -w "$d/$f"),$f"; done
parent=$(git ls-remote origin refs/heads/mac-installation | cut -f1)
[ -n "$parent" ] && git fetch -q origin mac-installation
c=$(git commit-tree "$(git write-tree)" ${parent:+-p "$parent"} -m "Version Mac $v")
git push origin "$c:refs/heads/mac-installation"
