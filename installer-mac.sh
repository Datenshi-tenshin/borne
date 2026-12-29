#!/bin/bash
# Installe ou réinstalle Borne sur ce Mac. Rien d'autre à installer avant :
#   curl -fsSL https://raw.githubusercontent.com/Datenshi-tenshin/borne/mac-installation/installer-mac.sh | bash
# Le moteur Electron vient de son site officiel et son empreinte est vérifiée. Les jeux et réglages (~/Borne) ne sont pas touchés.
set -euo pipefail
source="${BORNE_SOURCE:-https://raw.githubusercontent.com/Datenshi-tenshin/borne/mac-installation}"
[ "$(uname -s)" = Darwin ] || { echo "Ce programme installe Borne sur un Mac."; exit 1; }
arch=$(uname -m); [ "$arch" = x86_64 ] && arch=x64
# Terminal ouvert avec Rosetta : c'est bien un Mac Apple Silicon.
[ "$(sysctl -n sysctl.proc_translated 2>/dev/null || true)" = 1 ] && arch=arm64
if pgrep -xq Borne; then echo "Borne est ouverte. Quitte-la, puis relance l'installation."; exit 1; fi
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
prendre() { curl -fsSL --retry 3 -o "$2" "$1"; }
verifier() { [ "$(shasum -a 256 "$2" | cut -d' ' -f1)" = "$1" ] || { echo "Fichier abîmé pendant le téléchargement : $(basename "$2")"; exit 1; }; }
prendre "$source/borne-mac-$arch.txt" "$d/infos"
read -r version empreinte electron empreinteElectron < "$d/infos"
[[ "$version" =~ ^[0-9.]+$ && "$electron" =~ ^[0-9.]+$ ]] || { echo "Annonce illisible."; exit 1; }
echo "Borne $version : téléchargement (environ 130 Mo)..."
prendre "$source/borne-mac-$arch.tar.gz" "$d/borne.tar.gz"; verifier "$empreinte" "$d/borne.tar.gz"
prendre "https://github.com/electron/electron/releases/download/v$electron/electron-v$electron-darwin-$arch.zip" "$d/electron.zip"; verifier "$empreinteElectron" "$d/electron.zip"
tar -xzf "$d/borne.tar.gz" -C "$d"
ditto -x -k "$d/electron.zip" "$d/electron"
mv "$d/electron/Electron.app/Contents/Frameworks/Electron Framework.framework" "$d/Borne.app/Contents/Frameworks/"
# Signature locale : macOS refuse une application modifiée après coup.
codesign --force --deep --sign - "$d/Borne.app"
codesign --verify --deep "$d/Borne.app"
ou=/Applications; [ -w "$ou" ] || { ou="$HOME/Applications"; mkdir -p "$ou"; }
rm -rf "$ou/Borne.app.ancienne"
[ -d "$ou/Borne.app" ] && mv "$ou/Borne.app" "$ou/Borne.app.ancienne"
if ! ditto "$d/Borne.app" "$ou/Borne.app"; then
  rm -rf "$ou/Borne.app"; [ -d "$ou/Borne.app.ancienne" ] && mv "$ou/Borne.app.ancienne" "$ou/Borne.app"
  echo "L'installation a échoué, rien n'a changé."; exit 1
fi
rm -rf "$ou/Borne.app.ancienne"
echo "Borne $version est installée dans $ou."
