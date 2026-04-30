# Chess Move Analyzer

Browser extension for Chess.com that shows Stockfish.js move suggestions.

## Features

- Stockfish.js 18 Full NNUE and Lite engine modes
- Strength presets from fast time-based search to depth-based Ultimate mode
- Candidate line display with matching board highlights, configurable from 1 to 5 lines
- Live scoreboard with turn, evaluation, win/draw/black chances, best move, and move quality
- Collapsible in-game scoreboard panel for keeping analysis visible without covering the board
- Prediction-side controls for White, Black, or Both, with Both as the default tracking mode
- Move review tracking with best-move matching, centipawn loss, win chance swing, and accuracy totals
- Improved board polling and FEN state tracking for castling, en passant, halfmove, and fullmove data
- Chrome MV3 offscreen analysis support
- Firefox background analysis support
- TypeScript source in `src/ts`, compiled JavaScript output for extension packaging

## Development

Install dependencies:

```bash
npm ci
```

Type-check:

```bash
npm run check
```

Compile TypeScript:

```bash
npm run build
```

## Build Packages

The build scripts compile TypeScript and copy Stockfish.js assets from the npm
`stockfish` package. Large WASM files are not committed to this repository.

```bash
bash tools/make-chrome.sh dev
bash tools/make-firefox.sh dev
```

Chrome output:

```text
dist/build/chess-move-analyzer.chrome
dist/build/chess-move-analyzer_dev.chrome.zip
```

Firefox output:

```text
dist/build/chess-move-analyzer.firefox
dist/build/chess-move-analyzer_dev.firefox.xpi
```

## Release

GitHub Actions publishes releases from tags matching `v*.*.*`, or manually via
the `Release Extensions` workflow. Release assets are generated during the
workflow, so `dist/`, compiled `src/js/`, and Stockfish WASM assets are ignored
by git.

## License

This project is MIT licensed. Stockfish.js assets are GPLv3 and are fetched from
the npm `stockfish` package during builds.
