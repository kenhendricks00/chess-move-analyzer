(function initFirefoxBackground() {
const analyzer = new StockfishAnalyzer({
  full: [
    browser.runtime.getURL("stockfish/stockfish-18.js"),
    browser.runtime.getURL("stockfish/stockfish-18-single.js"),
  ],
  lite: [
    browser.runtime.getURL("stockfish/stockfish-18-lite.js"),
    browser.runtime.getURL("stockfish/stockfish-18-lite-single.js"),
  ],
});

function isBenignAnalysisError(error) {
  const message = error?.message || String(error || "");
  return (
    message.includes("Analysis superseded") ||
    message.includes("message channel closed") ||
    message.includes("Receiving end does not exist") ||
    message.includes("Could not establish connection") ||
    message.includes("Extension context invalidated")
  );
}

browser.runtime.onMessage.addListener((message) => {
  if (message.action !== "analyzeBoard") {
    return undefined;
  }

  return analyzer.analyzeFen(message.fen, message.options).catch((error) => {
    if (isBenignAnalysisError(error)) {
      return { superseded: true };
    }

    throw error;
  });
});
})();
