#!/bin/bash
# Double-click to install Glitter Glitch, or to update it to the newest version. How it does that is in mac/install.sh.
set -euo pipefail
cd "$(dirname "$0")"

name="Glitter Glitch"
id="com.chloedegucci.glitter-glitch"
port=47811   # changing this loses what the app has saved

app_version() { git log -1 --format=%cd --date=format:%Y.%m.%d; }
# Only the files Git knows about, without the ones that are not part of the page.
fill() { copy_page . ':!mac' ':!.github' ':!*.command' ':!README.md' ':!CLAUDE.md' ':!.githooks' ':!.gitignore' ':!tests' ':!package.json' ':!package-lock.json'; }

. mac/install.sh
