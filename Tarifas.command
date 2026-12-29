#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$PWD/.runtime:$PATH:/opt/homebrew/bin:/usr/local/bin"
export NEXT_TELEMETRY_DISABLED=1
if ! command -v node > /dev/null || [[ "$(node -p 'process.versions.node.split(".")[0]')" != 24 ]]; then
  echo 'Χρειάζεται Node.js 24. Δες τις οδηγίες εγκατάστασης στο README.md.'
  exit 1
fi
exec node tools/local.mjs --setup "$@"
