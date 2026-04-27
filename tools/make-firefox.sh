#!/usr/bin/env bash

set -euo pipefail

VERSION="${1:-dev}"
DESTINATION="dist/build/chess-move-analyzer.firefox"
STOCKFISH_SOURCE="node_modules/stockfish/src"

rm -rf "$DESTINATION"
mkdir -p "$DESTINATION/js" "$DESTINATION/pub" "$DESTINATION/res" "$DESTINATION/stockfish"

npm run build

cp -R src/js/. "$DESTINATION/js/"
cp -R src/pub/. "$DESTINATION/pub/"
cp -R src/res/. "$DESTINATION/res/"
cp "$STOCKFISH_SOURCE"/stockfish-18.js "$DESTINATION/stockfish/"
cp "$STOCKFISH_SOURCE"/stockfish-18.wasm "$DESTINATION/stockfish/"
cp "$STOCKFISH_SOURCE"/stockfish-18-single.js "$DESTINATION/stockfish/"
cp "$STOCKFISH_SOURCE"/stockfish-18-single.wasm "$DESTINATION/stockfish/"
cp "$STOCKFISH_SOURCE"/stockfish-18-lite.js "$DESTINATION/stockfish/"
cp "$STOCKFISH_SOURCE"/stockfish-18-lite.wasm "$DESTINATION/stockfish/"
cp "$STOCKFISH_SOURCE"/stockfish-18-lite-single.js "$DESTINATION/stockfish/"
cp "$STOCKFISH_SOURCE"/stockfish-18-lite-single.wasm "$DESTINATION/stockfish/"
cp platform/firefox/manifest.json "$DESTINATION/manifest.json"

(
  cd dist/build
  zip -rq "chess-move-analyzer_${VERSION}.firefox.xpi" "chess-move-analyzer.firefox"
)
