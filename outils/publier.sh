#!/bin/bash
# Publie la version de package.json sur la branche « maj ». Usage : outils/publier.sh "Nouveauté 1" "Nouveauté 2"
set -euo pipefail
cd "$(dirname "$0")/.."
npm test >/dev/null
npm run windows >/dev/null
v=$(node -p "require('./package.json').version")
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
cp dist/Borne-win32-x64/resources/app.asar "$d/borne-$v.asar"
node -e '
const fs = require("fs"), [d, v, ...notes] = process.argv.slice(1);
const sha256 = require("crypto").createHash("sha256").update(fs.readFileSync(`${d}/borne-${v}.asar`)).digest("hex");
fs.writeFileSync(`${d}/version.json`, JSON.stringify({ version: v, sha256, electron: require("./node_modules/electron/package.json").version, notes }, null, 1));
console.log(v, sha256);' "$d" "$v" "$@"
export GIT_INDEX_FILE="$d/index"
for f in "borne-$v.asar" version.json; do git update-index --add --cacheinfo "100644,$(git hash-object -w "$d/$f"),$f"; done
# Une branche à part, sans lien avec le code.
parent=$(git ls-remote origin refs/heads/maj | cut -f1)
[ -n "$parent" ] && git fetch -q origin maj
c=$(git commit-tree "$(git write-tree)" ${parent:+-p "$parent"} -m "Version $v")
git push origin "$c:refs/heads/maj"
