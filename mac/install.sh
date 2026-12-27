# Installs or updates one of the Mac apps. The Update file in the folder above runs this, after it has set:
#   name, id, port   the app's name, its name for macOS, and the port its page is on. Another port loses what the app has saved
#   fill             puts the app's files in "$inside". It can use copy_page, "$work" (thrown away afterwards) and stop "why"
#   app_version      says the version
#   more_settings    more lines for Info.plist, if the app needs them
# Its first half gets the newest version from GitHub and then starts the Update file again, so a new version of this file counts at once.
# TRY_IN=<folder> "./Update <name>.command" --local tries it out: nothing you use is touched.
#
# This file is the same in Cratebender, Flowstate, Glitter Glitch and Portfolio. Change it in Cratebender first (the
# crate-bender repository), then run "sh mac/shared.sh copy" in the others. Their check before a push says when a copy is behind.

app="/Applications/$name.app"
[ -w /Applications ] || app="$HOME/Applications/$name.app"
if [ -n "${TRY_IN:-}" ]; then # a trial: put it in that folder instead, as another app that can't meet the real one
  app="$TRY_IN/$name.app" id="$id.try" port=$((port + 1000)) NO_OPEN=1
fi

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

# copy_page <folder> <what to leave out>: puts the files Git knows about in the app, for an app that is only a page.
copy_page() {
  git -C "$1" ls-files -z -- "${@:2}" | while IFS= read -r -d '' file; do
    mkdir -p "$inside/app/$(dirname "$file")"
    cp "$1/$file" "$inside/app/$file"
  done
}
fill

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
  <key>CFBundleShortVersionString</key><string>$(app_version)</string>
  <key>CFBundleVersion</key><string>$(git log -1 --format=%ct)</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>AppPort</key><string>$port</string>${more_settings:-}
</dict></plist>
PLIST

# With an Apple account in Xcode the app keeps one identity, so macOS does not ask for permissions again after each update.
identity=""
[ -n "${TRY_IN:-}" ] || identity="$(security find-identity -v -p codesigning | awk '/Apple Development/ {print $2; exit}')"
{ [ -n "$identity" ] && codesign --force --sign "$identity" "$built" 2>/dev/null; } || codesign --force --sign - "$built" 2>/dev/null \
  || stop "the app could not be signed."

echo "Installing..."
[ -n "${TRY_IN:-}" ] || osascript -e "if application id \"$id\" is running then tell application id \"$id\" to quit" >/dev/null 2>&1 && sleep 1 || true
mkdir -p "$(dirname "$app")"
rm -rf "$app.new"
ditto "$built" "$app.new"
rm -rf "$app"
mv "$app.new" "$app"
[ -n "${NO_OPEN:-}" ] || open "$app"

echo
echo "Done. $name is in $(dirname "$app"), at version $(app_version), $(git log -1 --format='%h from %ad' --date=format:'%b %e')."
[ -n "${NO_OPEN:-}" ] || echo "You can close this window."
