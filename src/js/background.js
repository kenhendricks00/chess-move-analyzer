const analyzer = new StockfishAnalyzer(
  browser.runtime.getURL("stockfish/stockfish.wasm.js")
);

browser.runtime.onMessage.addListener((message) => {
  if (message.action !== "analyzeBoard") {
    return undefined;
  }

  return analyzer.analyzeFen(message.fen).then((move) => ({ move }));
});
