const analyzer = new StockfishAnalyzer(
  chrome.runtime.getURL("stockfish/stockfish.wasm.js")
);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== "offscreen" || message?.action !== "analyzeBoard") {
    return undefined;
  }

  analyzer
    .analyzeFen(message.fen)
    .then((move) => {
      sendResponse({ move });
    })
    .catch((error) => {
      console.error("Stockfish analysis error:", error);
      sendResponse({ error: error.message });
    });

  return true;
});
