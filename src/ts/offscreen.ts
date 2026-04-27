(function initOffscreen() {
const analyzer = new StockfishAnalyzer({
  full: [
    chrome.runtime.getURL("stockfish/stockfish-18.js"),
    chrome.runtime.getURL("stockfish/stockfish-18-single.js"),
  ],
  lite: [
    chrome.runtime.getURL("stockfish/stockfish-18-lite.js"),
    chrome.runtime.getURL("stockfish/stockfish-18-lite-single.js"),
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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== "offscreen") {
    return undefined;
  }

  if (message.action === "ping") {
    sendResponse({ ok: true });
    return undefined;
  }

  if (message.action !== "analyzeBoard") {
    return undefined;
  }

  analyzer
    .analyzeFen(message.fen, message.options)
    .then((analysis) => {
      sendResponse(analysis);
    })
    .catch((error) => {
      if (isBenignAnalysisError(error)) {
        sendResponse({ superseded: true });
        return;
      }

      console.error("Stockfish analysis error:", error);
      sendResponse({ error: error.message });
    });

  return true;
});
})();
