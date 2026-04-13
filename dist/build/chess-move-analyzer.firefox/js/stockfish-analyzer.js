(function initStockfishAnalyzer(global) {
  class StockfishAnalyzer {
    constructor(workerScriptUrl) {
      this.workerScriptUrl = workerScriptUrl;
      this.worker = null;
      this.readyPromise = null;
      this.queue = [];
      this.currentTask = null;
      this.fenCache = new Map();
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

        this.worker.onmessage = (event) => {
          const line =
            typeof event.data === "string" ? event.data : String(event.data);

          if (!initialized && line === "uciok") {
            initialized = true;
            this.worker.postMessage("ucinewgame");
            resolve();
            return;
          }

          this.handleWorkerMessage(line);
        };

        this.worker.onerror = (event) => {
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

      const depth = nextTask.fen.includes("rnbqkbnr") ? 14 : 18;
      this.worker.postMessage(`position fen ${nextTask.fen}`);
      this.worker.postMessage(`go depth ${depth}`);
    }

    rejectAll(error) {
      if (this.currentTask) {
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
