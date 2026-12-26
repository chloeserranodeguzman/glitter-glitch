#!/bin/bash
# Double-click to install Glitter Glitch, or to update it to the newest version.
set -euo pipefail
cd "$(dirname "$0")"

name="Glitter Glitch"
id="com.chloedegucci.glitter-glitch"
port=47811   # changing this loses what the app has saved

app="/Applications/$name.app"
[ -w /Applications ] || app="$HOME/Applications/$name.app"

stop() {
  echo
  echo "Not updated: $1"
  [ ! -d "$app" ] || echo "The $name you already have still works."
  exit 1
}

xcode-select -p >/dev/null 2>&1 || { xcode-select --install 2>/dev/null || true; stop "Apple's command line tools are missing. Click Install in the window that opened, wait for it to finish, then try again."; }

if [ "${1:-}" != "--local" ]; then
  echo "Getting the newest version of $name..."
  git fetch --quiet --prune origin || stop "GitHub could not be reached, or Git is not signed in to it."
  # Once this branch is merged into main, carry on from main.
  if ! git rev-parse --quiet --verify '@{upstream}' >/dev/null || git merge-base --is-ancestor HEAD origin/main; then
    git checkout --quiet main || stop "your own changes are in the way of switching to main. Commit them first."
  fi
  git merge --quiet --ff-only '@{upstream}' || stop "your own changes clash with the new version. Commit them, then run git pull."
  exec "./$(basename "$0")" --local # the new version of this file
fi

echo "Building $name..."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
built="$work/$name.app"
inside="$built/Contents/Resources"
mkdir -p "$built/Contents/MacOS" "$inside/app"

# Only the files Git knows about, without the ones that are not part of the page.
git ls-files -z -- ':!mac' ':!.github' ':!*.command' ':!README.md' ':!CLAUDE.md' ':!.githooks' ':!.gitignore' ':!tests' ':!package.json' ':!package-lock.json' | while IFS= read -r -d '' file; do
  mkdir -p "$inside/app/$(dirname "$file")"
  cp "$file" "$inside/app/$file"
done

swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos13.0" -o "$built/Contents/MacOS/app" mac/App.swift 2>"$work/log" \
  || { grep "error:" "$work/log" | head; stop "the app could not be built. Updating Apple's command line tools in System Settings > General > Software Update may help."; }

mkdir "$work/icon.iconset"
for size in 16 32 128 256 512; do
  sips -z $size $size mac/icon.png --out "$work/icon.iconset/icon_${size}x$size.png" >/dev/null
  sips -z $((size * 2)) $((size * 2)) mac/icon.png --out "$work/icon.iconset/icon_${size}x$size@2x.png" >/dev/null
done
iconutil -c icns -o "$inside/icon.icns" "$work/icon.iconset"

cat >"$built/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>$name</string>
  <key>CFBundleIdentifier</key><string>$id</string>
  <key>CFBundleExecutable</key><string>app</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$(git log -1 --format=%cd --date=format:%Y.%m.%d)</string>
  <key>CFBundleVersion</key><string>$(git log -1 --format=%ct)</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>AppPort</key><string>$port</string>
  <key>NSMicrophoneUsageDescription</key><string>So the visuals can follow the music in the room. Nothing is recorded.</string>
</dict></plist>
PLIST

# With an Apple account in Xcode the app keeps one identity, so macOS does not ask for permissions again after each update.
identity="$(security find-identity -v -p codesigning | awk '/Apple Development/ {print $2; exit}')"
{ [ -n "$identity" ] && codesign --force --sign "$identity" "$built" 2>/dev/null; } || codesign --force --sign - "$built" 2>/dev/null \
  || stop "the app could not be signed."

echo "Installing..."
osascript -e "if application id \"$id\" is running then tell application id \"$id\" to quit" >/dev/null 2>&1 && sleep 1 || true
mkdir -p "$(dirname "$app")"
rm -rf "$app.new"
ditto "$built" "$app.new"
rm -rf "$app"
mv "$app.new" "$app"
[ -n "${NO_OPEN:-}" ] || open "$app"

echo
echo "Done. $name is in $(dirname "$app"), at version $(git log -1 --format='%h from %ad' --date=format:'%b %e')."
[ -n "${NO_OPEN:-}" ] || echo "You can close this window."
