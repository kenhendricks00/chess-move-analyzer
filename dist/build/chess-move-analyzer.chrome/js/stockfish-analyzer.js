(function initStockfishAnalyzer(global) {
  class StockfishAnalyzer {
    constructor(workerScriptUrl) {
      this.workerScriptUrl = workerScriptUrl;
      this.worker = null;
      this.readyPromise = null;
      this.queue = [];
      this.currentTask = null;
      this.fenCache = new Map();
      this.readyTimeoutMs = 15000;
      this.analysisTimeoutMs = 30000;
    }

    async analyzeFen(fen) {
      const cachedMove = this.fenCache.get(fen);
      if (cachedMove) {
        return cachedMove;
      }

      await this.ensureReady();

      return new Promise((resolve, reject) => {
        this.queue.push({ fen, resolve, reject });
        this.processQueue();
      });
    }

    async ensureReady() {
      if (this.readyPromise) {
        return this.readyPromise;
      }

      this.worker = new Worker(this.workerScriptUrl);

      this.readyPromise = new Promise((resolve, reject) => {
        let initialized = false;
        const timeoutId = global.setTimeout(() => {
          if (initialized) {
            return;
          }

          const error = new Error("Stockfish initialization timed out.");
          this.rejectAll(error);
          reject(error);
        }, this.readyTimeoutMs);

        this.worker.onmessage = (event) => {
          const line =
            typeof event.data === "string" ? event.data : String(event.data);

          if (!initialized && line === "uciok") {
            initialized = true;
            global.clearTimeout(timeoutId);
            this.worker.postMessage("ucinewgame");
            resolve();
            return;
          }

          this.handleWorkerMessage(line);
        };

        this.worker.onerror = (event) => {
          global.clearTimeout(timeoutId);
          const error = new Error(event.message || "Stockfish worker failed.");
          this.rejectAll(error);
          reject(error);
        };

        this.worker.postMessage("uci");
      });

      return this.readyPromise;
    }

    handleWorkerMessage(line) {
      if (!line.startsWith("bestmove") || !this.currentTask) {
        return;
      }

      const bestMove = line.split(" ")[1];
      if (!bestMove) {
        return;
      }

      this.fenCache.set(this.currentTask.fen, bestMove);
      global.clearTimeout(this.currentTask.timeoutId);
      this.currentTask.resolve(bestMove);
      this.currentTask = null;
      this.processQueue();
    }

    processQueue() {
      if (!this.worker || this.currentTask || this.queue.length === 0) {
        return;
      }

      const nextTask = this.queue.shift();
      this.currentTask = nextTask;
      this.currentTask.timeoutId = global.setTimeout(() => {
        const error = new Error("Stockfish analysis timed out.");
        this.rejectAll(error);
      }, this.analysisTimeoutMs);

      const depth = nextTask.fen.includes("rnbqkbnr") ? 14 : 18;
      this.worker.postMessage(`position fen ${nextTask.fen}`);
      this.worker.postMessage(`go depth ${depth}`);
    }

    rejectAll(error) {
      if (this.currentTask) {
        global.clearTimeout(this.currentTask.timeoutId);
        this.currentTask.reject(error);
        this.currentTask = null;
      }

      while (this.queue.length > 0) {
        const queuedTask = this.queue.shift();
        queuedTask.reject(error);
      }

      if (this.worker) {
        this.worker.terminate();
        this.worker = null;
      }

      this.readyPromise = null;
    }
  }

  global.StockfishAnalyzer = StockfishAnalyzer;
})(globalThis);
