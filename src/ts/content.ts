(function initContentScript() {
let isAutoAnalyzeEnabled = false;
let moveObserver = null;
let previousHighlights = [];
let activeAnalysisId = 0;
let latestAnalysisFen = null;
let pendingAnalysisTimer = null;
let boardSettleTimer = null;
let canAnalyzeCurrentPosition = false;
let lastObservedBoardState = null;
let lastObservedBoardSignature = null;
let selectedEngineMode = "full";
let selectedAnalysisSettings = {
  searchMode: "time",
  movetime: 3000,
  depth: 18,
  multiPv: 1,
  hashMb: 256,
  threads: 4,
};
const CANDIDATE_HIGHLIGHT_COLORS = [
  "#22c55e",
  "#3b82f6",
  "#f59e0b",
  "#a855f7",
  "#ef4444",
];

// Toast system setup
const toastContainer = document.createElement("div");
toastContainer.style.cssText = `
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 10000;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
  width: 300px;
  pointer-events: none;
`;
document.body.appendChild(toastContainer);

// Move display toast
const moveDisplay = document.createElement("div");
moveDisplay.style.cssText = `
  background-color: #262421;
  color: #fff;
  padding: 16px;
  border-radius: 4px;
  margin-bottom: 10px;
  font-size: 14px;
  display: none;
  transition: all 0.3s ease-in-out;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  border: 1px solid #404040;
`;
toastContainer.appendChild(moveDisplay);

// Loading indicator toast
const loadingToast = document.createElement("div");
loadingToast.style.cssText = `
  background-color: #262421;
  color: #fff;
  padding: 16px;
  border-radius: 4px;
  margin-bottom: 10px;
  font-size: 14px;
  display: none;
  align-items: center;
  gap: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  border: 1px solid #404040;
`;

// Add loading spinner
const spinner = document.createElement("div");
spinner.style.cssText = `
  width: 16px;
  height: 16px;
  border: 2px solid #404040;
  border-top: 2px solid #7fa650;
  border-radius: 50%;
  animation: spin 1s linear infinite;
`;

// Add spinner animation
const style = document.createElement("style");
style.textContent = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  
  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateX(100%);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }
  
  @keyframes slideOut {
    from {
      opacity: 1;
      transform: translateX(0);
    }
    to {
      opacity: 0;
      transform: translateX(100%);
    }
  }
`;
document.head.appendChild(style);

const loadingText = document.createElement("span");
loadingText.textContent = "Analyzing position...";
loadingToast.appendChild(spinner);
loadingToast.appendChild(loadingText);
toastContainer.appendChild(loadingToast);

function showLoadingLegacy(activeColor) {
  if (!isAutoAnalyzeEnabled) return;
  clearHighlights();
  loadingText.textContent = `Analyzing ${getColorLabel(activeColor)} move...`;
  loadingToast.style.display = "flex";
  loadingToast.style.animation = "slideIn 0.3s ease-out forwards";
  moveDisplay.style.display = "none";
}

function hideLoadingLegacy() {
  loadingToast.style.animation = "slideOut 0.3s ease-in forwards";
  setTimeout(() => {
    loadingToast.style.display = "none";
  }, 300);
}

function showBestMoveLegacy(move) {
  if (!isAutoAnalyzeEnabled) return;

  // Check for promotion move
  if (move.length === 5) {
    let promotionPiece = "";
    switch (move[4].toLowerCase()) {
      case "q":
        promotionPiece = "Queen";
        break;
      case "r":
        promotionPiece = "Rook";
        break;
      case "b":
        promotionPiece = "Bishop";
        break;
      case "n":
        promotionPiece = "Knight";
        break;
    }

    moveDisplay.innerHTML = `
      <div style="margin-bottom: 8px;">
        <span style="color: #7fa650; font-weight: 600;">Best move:</span>
        <span style="font-weight: 500;"> ${move.substring(0, 4)}</span>
      </div>
      <div style="font-size: 13px; color: #a8a8a8;">
        <span style="color: #f1c40f;">★</span> Promote to ${promotionPiece}
      </div>
    `;
  } else {
    moveDisplay.innerHTML = `
      <span style="color: #7fa650; font-weight: 600;">Best move:</span>
      <span style="font-weight: 500;"> ${move}</span>
    `;
  }

  moveDisplay.style.display = "block";
  moveDisplay.style.animation = "slideIn 0.3s ease-out forwards";
  hideLoading();
  highlightBestMove(move);
}

function hideBestMove() {
  moveDisplay.style.animation = "slideOut 0.3s ease-in forwards";
  setTimeout(() => {
    moveDisplay.style.display = "none";
  }, 300);
  hideLoading();
  clearHighlights();
}

function showLoading(activeColor) {
  if (!isAutoAnalyzeEnabled) return;
  clearHighlights();
  loadingText.textContent = `Analyzing ${getColorLabel(activeColor)} move...`;
  loadingToast.style.display = "flex";
  moveDisplay.style.display = "none";
}

function hideLoading() {
  loadingToast.style.display = "none";
}

function getCandidateColor(index) {
  return CANDIDATE_HIGHLIGHT_COLORS[
    index % CANDIDATE_HIGHLIGHT_COLORS.length
  ];
}

function hexToRgba(hex, alpha) {
  const value = hex.replace("#", "");
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function getMoveSquares(move) {
  if (!move || move.length < 4) {
    return null;
  }

  const charToNum = { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8 };
  const fromFile = charToNum[move[0]];
  const toFile = charToNum[move[2]];

  if (!fromFile || !toFile) {
    return null;
  }

  return {
    fromSquare: `${fromFile}${move[1]}`,
    toSquare: `${toFile}${move[3]}`,
  };
}

function createMoveHighlight(square, color, index, isTarget) {
  const highlight = document.createElement("div");
  highlight.className = `highlight cheat-highlight square-${square}`;
  highlight.style.cssText = `
    background:${hexToRgba(color, isTarget ? 0.55 : 0.3)};
    box-shadow: inset 0 0 0 ${isTarget ? 4 : 2}px ${color};
    z-index:${20 + index};
    position:absolute;
    pointer-events:none;
    box-sizing:border-box;
    display:flex;
    align-items:flex-start;
    justify-content:flex-end;
    color:#fff;
    font-size:16px;
    font-weight:700;
    line-height:1;
    padding:4px;
    text-shadow:0 1px 2px rgba(0, 0, 0, 0.6);
  `;
  if (isTarget) {
    highlight.textContent = String(index + 1);
  }
  return highlight;
}

function highlightBestMove(bestMove, lines = []) {
  // Remove existing highlights
  previousHighlights.forEach((highlight) => highlight.remove());
  previousHighlights = [];

  const chessboard = document.querySelector("wc-chess-board");
  if (!chessboard) {
    console.error("Chessboard not found for highlighting.");
    return;
  }

  const candidateMoves = lines
    .map((line) => line.move || line.pv?.[0])
    .filter(Boolean);
  const moves = candidateMoves.length > 0 ? candidateMoves : [bestMove];
  const uniqueMoves = [];

  for (const move of moves) {
    if (!uniqueMoves.includes(move)) {
      uniqueMoves.push(move);
    }
  }

  if (bestMove && !uniqueMoves.includes(bestMove)) {
    uniqueMoves.unshift(bestMove);
  }

  if (uniqueMoves.length === 0 || !bestMove || bestMove.length < 4) {
    console.error("Invalid best move:", bestMove);
    return;
  }

  uniqueMoves.slice(0, 5).forEach((move, index) => {
    const squares = getMoveSquares(move);
    if (!squares) {
      return;
    }

    const color = getCandidateColor(index);
    const initialHighlight = createMoveHighlight(
      squares.fromSquare,
      color,
      index,
      false
    );
    const finalHighlight = createMoveHighlight(
      squares.toSquare,
      color,
      index,
      true
    );

    chessboard.appendChild(initialHighlight);
    chessboard.appendChild(finalHighlight);
    previousHighlights.push(initialHighlight, finalHighlight);
  });
}

function clearHighlights() {
  previousHighlights.forEach((highlight) => highlight.remove());
  previousHighlights = [];
}

function getColorLabel(activeColor) {
  return activeColor === "b" ? "Black" : "White";
}

function formatScore(line) {
  if (!line || line.score === null || line.score === undefined) {
    return "";
  }

  if (line.scoreType === "mate") {
    return `M${line.score}`;
  }

  const pawns = line.score / 100;
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(2)}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderCandidateLines(lines = []) {
  if (lines.length <= 1) {
    return "";
  }

  const rows = lines
    .map((line, index) => {
      const score = formatScore(line);
      const pv = line.pv ? line.pv.slice(0, 5).join(" ") : line.move;
      const color = getCandidateColor(index);
      return `
        <div style="display:flex; justify-content:space-between; gap:8px; margin-top:6px; font-size:12px; color:#c8c8c8;">
          <span style="display:flex; align-items:center; gap:6px; min-width:0;">
            <span style="width:9px; height:9px; border-radius:2px; background:${color}; flex:0 0 auto;"></span>
            <span>${line.multipv}. ${escapeHtml(pv)}</span>
          </span>
          <span style="color:#a8a8a8;">${escapeHtml(score)}</span>
        </div>
      `;
    })
    .join("");

  return `<div style="margin-top:8px; border-top:1px solid #404040; padding-top:6px;">${rows}</div>`;
}

function showBestMove(analysis, activeColor) {
  if (!isAutoAnalyzeEnabled) return;
  const move = typeof analysis === "string" ? analysis : analysis.move;
  const lines = typeof analysis === "string" ? [] : analysis.lines || [];
  const requestedLines =
    typeof analysis === "string"
      ? selectedAnalysisSettings.multiPv
      : analysis.multiPv || selectedAnalysisSettings.multiPv || 1;
  const engineMode =
    typeof analysis === "string"
      ? selectedEngineMode
      : analysis.engineMode || selectedEngineMode;
  const actualDepth =
    typeof analysis === "string" ? null : analysis.actualDepth || null;
  const requestedDepth =
    typeof analysis === "string"
      ? selectedAnalysisSettings.depth
      : analysis.requestedDepth || selectedAnalysisSettings.depth;
  const depthLabel = actualDepth
    ? ` - d${actualDepth}${requestedDepth ? `/${requestedDepth}` : ""}`
    : "";
  const timeLabel =
    typeof analysis === "string"
      ? ""
      : Number.isFinite(analysis.elapsedMs)
      ? ` - ${(analysis.elapsedMs / 1000).toFixed(1)}s`
      : "";
  const candidateLines = renderCandidateLines(lines);
  const lineLabel = requestedLines > 1 ? `${requestedLines} lines` : "1 line";
  const modeLabel = `${
    engineMode === "lite" ? "Lite" : "Full"
  } - ${lineLabel}${depthLabel}${timeLabel}`;

  // Check for promotion move (length of 5 where last char is the promotion piece)
  if (move.length === 5) {
    let promotionPiece = "";
    switch (move[4].toLowerCase()) {
      case "q":
        promotionPiece = "Queen";
        break;
      case "r":
        promotionPiece = "Rook";
        break;
      case "b":
        promotionPiece = "Bishop";
        break;
      case "n":
        promotionPiece = "Knight";
        break;
    }

    moveDisplay.innerHTML = `
      <div style="font-weight: bold; margin-bottom: 4px;">Best for ${getColorLabel(
        activeColor
      )}: ${move.substring(
        0,
        4
      )}</div>
      <div style="color: #ffd700; font-size: 12px;">Promote to ${promotionPiece}</div>
      <div style="font-size: 11px; color: #8f8f8f; margin-top: 6px;">${modeLabel}</div>
      ${candidateLines}
    `;
  } else {
    moveDisplay.innerHTML = `
      <div style="font-weight: bold;">Best for ${getColorLabel(activeColor)}: ${move}</div>
      <div style="font-size: 11px; color: #8f8f8f; margin-top: 6px;">${modeLabel}</div>
      ${candidateLines}
    `;
  }

  moveDisplay.style.display = "block";
  hideLoading();
  highlightBestMove(move, lines);
}

function hideBestMoveLegacy() {
  moveDisplay.style.display = "none";
  hideLoading();
  clearHighlights();
}

function hideAnalysisUi() {
  hideLoading();
  moveDisplay.style.display = "none";
  clearHighlights();
}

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

function cancelPendingAnalysis() {
  if (pendingAnalysisTimer) {
    clearTimeout(pendingAnalysisTimer);
    pendingAnalysisTimer = null;
  }
}

function cancelBoardSettleCheck() {
  if (boardSettleTimer) {
    clearTimeout(boardSettleTimer);
    boardSettleTimer = null;
  }
}

function invalidateCurrentAnalysis() {
  canAnalyzeCurrentPosition = false;
  activeAnalysisId++;
  latestAnalysisFen = null;
  cancelPendingAnalysis();
  cancelBoardSettleCheck();
  hideAnalysisUi();
}

function scheduleAnalysisAfterOpponentMove(playerColor) {
  cancelPendingAnalysis();
  activeAnalysisId++;
  latestAnalysisFen = null;
  hideAnalysisUi();
  canAnalyzeCurrentPosition = true;

  pendingAnalysisTimer = setTimeout(() => {
    pendingAnalysisTimer = null;
    if (!isAutoAnalyzeEnabled || !canAnalyzeCurrentPosition) {
      return;
    }

    analyzeBoardState(playerColor);
  }, 700);
}

function serializeBoard(board) {
  return board
    .map((row) => row.map((cell) => cell || "--").join(","))
    .join("/");
}

function getChangedPieces(previousBoard, currentBoard) {
  const removed = [];
  const added = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const previousPiece = previousBoard?.[row]?.[col] || null;
      const currentPiece = currentBoard?.[row]?.[col] || null;

      if (previousPiece === currentPiece) {
        continue;
      }

      if (previousPiece) {
        removed.push(previousPiece);
      }

      if (currentPiece) {
        added.push(currentPiece);
      }
    }
  }

  return { removed, added };
}

function inferMovedColor(previousBoard, currentBoard) {
  if (!previousBoard || !currentBoard) {
    return null;
  }

  const { removed, added } = getChangedPieces(previousBoard, currentBoard);
  const movedColors = ["w", "b"].filter((color) => {
    const removedOwn = removed.some((piece) => piece[0] === color);
    const addedOwn = added.some((piece) => piece[0] === color);
    return removedOwn && addedOwn;
  });

  return movedColors.length === 1 ? movedColors[0] : null;
}

function scheduleBoardSettleCheck(playerColor) {
  cancelBoardSettleCheck();

  boardSettleTimer = setTimeout(() => {
    boardSettleTimer = null;
    if (!isAutoAnalyzeEnabled) {
      return;
    }

    const currentBoard = getBoardState();
    const currentSignature = serializeBoard(currentBoard);
    if (currentSignature === lastObservedBoardSignature) {
      return;
    }

    const movedColor = inferMovedColor(lastObservedBoardState, currentBoard);
    lastObservedBoardState = currentBoard;
    lastObservedBoardSignature = currentSignature;

    const playerPieceColor = playerColor === "white" ? "w" : "b";
    const opponentPieceColor = playerColor === "white" ? "b" : "w";

    if (movedColor === playerPieceColor) {
      invalidateCurrentAnalysis();
      return;
    }

    if (movedColor === opponentPieceColor || movedColor === null) {
      scheduleAnalysisAfterOpponentMove(playerColor);
    }
  }, 700);
}

function analyzeBoardState(playerColor) {
  if (!isAutoAnalyzeEnabled) {
    activeAnalysisId++;
    latestAnalysisFen = null;
    hideBestMove();
    return;
  }

  if (!canAnalyzeCurrentPosition) {
    console.log("Waiting for opponent move before analyzing.");
    return;
  }

  console.log("Auto-analyzing board state...");
  const boardState = getBoardState();
  if (!boardState) {
    activeAnalysisId++;
    latestAnalysisFen = null;
    hideAnalysisUi();
    return;
  }

  const activeTurn = playerColor === "white" ? "w" : "b";
  const fen = boardToFen(boardState, activeTurn);

  // Validate turn
  const currentTurn = fen.split(" ")[1];
  if (currentTurn !== activeTurn) {
    console.log("Not player's turn");
    activeAnalysisId++;
    latestAnalysisFen = null;
    hideBestMove();
    return;
  }

  const analysisId = ++activeAnalysisId;
  latestAnalysisFen = fen;

  showLoading(activeTurn);

  extensionAPI.runtime
    .sendMessage({
      action: "analyzeBoard",
      fen: fen,
      options: {
        engineMode: selectedEngineMode,
        ...selectedAnalysisSettings,
      },
    })
    .then((analysis) => {
      if (
        !isAutoAnalyzeEnabled ||
        analysisId !== activeAnalysisId ||
        fen !== latestAnalysisFen
      ) {
        return;
      }

      if (analysis && analysis.superseded) {
        return;
      }

      if (analysis && analysis.error && isBenignAnalysisError(analysis.error)) {
        return;
      }

      if (analysis && analysis.error) {
        console.error("Analysis error:", analysis.error);
        hideAnalysisUi();
        return;
      }

      if (analysis && analysis.move) {
        console.log("Received analysis:", analysis.move);
        showBestMove(analysis, activeTurn);
      } else {
        hideAnalysisUi();
      }
    })
    .catch((error) => {
      if (analysisId !== activeAnalysisId || isBenignAnalysisError(error)) {
        return;
      }
      console.error("Analysis error:", error);
      hideAnalysisUi();
    });
}

// Message listener
function setupMoveObserver(playerColor) {
  if (moveObserver) {
    moveObserver.disconnect();
  }
  cancelBoardSettleCheck();

  // Find the chess board
  const board = document.querySelector("wc-chess-board");
  if (!board) return;

  lastObservedBoardState = getBoardState();
  lastObservedBoardSignature = serializeBoard(lastObservedBoardState);

  // Wait until Chess.com finishes its move animation, then compare board snapshots.
  moveObserver = new MutationObserver((mutations) => {
    if (!isAutoAnalyzeEnabled) return;

    const hasBoardChange = mutations.some((mutation) => {
      const target = mutation.target as Element;
      return (
        mutation.type === "childList" ||
        (mutation.type === "attributes" &&
          target?.classList?.contains("piece"))
      );
    });

    if (hasBoardChange) {
      scheduleBoardSettleCheck(playerColor);
    }
  });

  // Start observing the board
  moveObserver.observe(board, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"],
  });
}

// Add moveObserver setup to the toggleAutoAnalyze handler
extensionAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log("Content script received message:", message);

  if (message.action === "toggleAutoAnalyze") {
    isAutoAnalyzeEnabled = message.enabled;
    if (message.engineMode) {
      selectedEngineMode = message.engineMode;
    }
    if (message.analysisSettings) {
      selectedAnalysisSettings = {
        ...selectedAnalysisSettings,
        ...message.analysisSettings,
      };
    }
    if (isAutoAnalyzeEnabled) {
      extensionAPI.storage.local.get("playerColor").then((result) => {
        console.log("Starting analysis with color:", result.playerColor);
        invalidateCurrentAnalysis();
        setupMoveObserver(result.playerColor || "white");
        canAnalyzeCurrentPosition = true;
        analyzeBoardState(result.playerColor || "white");
      });
    } else {
      invalidateCurrentAnalysis();
      if (moveObserver) {
        moveObserver.disconnect();
        moveObserver = null;
      }
    }
    sendResponse({ ok: true });
    return undefined;
  }

  if (message.action === "colorChanged") {
    invalidateCurrentAnalysis();
    if (isAutoAnalyzeEnabled) {
      setupMoveObserver(message.color || "white");
      canAnalyzeCurrentPosition = true;
      analyzeBoardState(message.color || "white");
    }
    sendResponse({ ok: true });
    return undefined;
  }

  if (message.action === "engineSettingsChanged") {
    if (message.engineMode) {
      selectedEngineMode = message.engineMode;
    }
    if (message.analysisSettings) {
      selectedAnalysisSettings = {
        ...selectedAnalysisSettings,
        ...message.analysisSettings,
      };
    }
    activeAnalysisId++;
    latestAnalysisFen = null;
    cancelPendingAnalysis();
    hideAnalysisUi();
    if (isAutoAnalyzeEnabled) {
      extensionAPI.storage.local.get("playerColor").then((result) => {
        canAnalyzeCurrentPosition = true;
        analyzeBoardState(result.playerColor || "white");
      });
    }
    sendResponse({
      ok: true,
      engineMode: selectedEngineMode,
      analysisSettings: selectedAnalysisSettings,
    });
    return undefined;
  }
});

// Utility functions (getBoardState and boardToFen remain unchanged)
function getBoardState() {
  console.log("Getting board state...");
  const pieces = document.querySelectorAll(".piece");
  const board = Array(8)
    .fill(null)
    .map(() => Array(8).fill(null));

  pieces.forEach((piece) => {
    const classList = piece.className;
    const match = classList.match(/square-(\d)(\d)/);
    if (match) {
      const row = 8 - parseInt(match[2], 10);
      const col = parseInt(match[1], 10) - 1;
      const typeMatch = classList.match(/\b[bw][pnbrqk]\b/);
      if (typeMatch) {
        board[row][col] = typeMatch[0];
      }
    }
  });
  return board;
}

function boardToFen(board, activeColor = "w") {
  let fen = board
    .map((row) =>
      row
        .map((cell) => {
          if (!cell) return "1";
          const piece = cell[1].toLowerCase();
          return cell[0] === "w" ? piece.toUpperCase() : piece;
        })
        .join("")
        .replace(/1+/g, (match) => match.length)
    )
    .join("/");

  const castlingRights = getCastlingRights(board);
  const enPassant = "-";
  const halfmoveClock = "0";
  const fullmoveNumber = "1";

  return `${fen} ${activeColor} ${castlingRights} ${enPassant} ${halfmoveClock} ${fullmoveNumber}`;
}

function getCastlingRights(board) {
  let rights = "";

  if (board[7][4] === "wk") {
    if (board[7][7] === "wr") rights += "K";
    if (board[7][0] === "wr") rights += "Q";
  }

  if (board[0][4] === "bk") {
    if (board[0][7] === "br") rights += "k";
    if (board[0][0] === "br") rights += "q";
  }

  return rights || "-";
}
})();
