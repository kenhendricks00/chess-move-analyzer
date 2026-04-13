#!/usr/bin/env bash

set -euo pipefail

VERSION="${1:-dev}"
DESTINATION="dist/build/chess-move-analyzer.firefox"

rm -rf "$DESTINATION"
mkdir -p "$DESTINATION"

cp -R src/. "$DESTINATION/"
cp platform/firefox/manifest.json "$DESTINATION/manifest.json"

(
  cd dist/build
  zip -rq "chess-move-analyzer_${VERSION}.firefox.xpi" "chess-move-analyzer.firefox"
)
