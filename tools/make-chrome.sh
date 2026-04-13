#!/usr/bin/env bash

set -euo pipefail

VERSION="${1:-dev}"
DESTINATION="dist/build/chess-move-analyzer.chrome"

rm -rf "$DESTINATION"
mkdir -p "$DESTINATION"

cp -R src/. "$DESTINATION/"
cp platform/chrome/manifest.json "$DESTINATION/manifest.json"

(
  cd dist/build
  zip -rq "chess-move-analyzer_${VERSION}.chrome.zip" "chess-move-analyzer.chrome"
)
