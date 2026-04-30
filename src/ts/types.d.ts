type EngineMode = "full" | "lite";
type SearchMode = "time" | "depth";

interface AnalysisSettings {
  engineMode?: EngineMode;
  searchMode?: SearchMode;
  movetime?: number;
  depth?: number;
  multiPv?: number;
  hashMb?: number;
  threads?: number;
}

interface NormalizedAnalysisSettings extends Required<AnalysisSettings> {
  searchLimit: number;
  engineConfigKey: string;
}

interface CandidateLine {
  multipv: number;
  move: string;
  pv: string[];
  depth: number | null;
  scoreType: "cp" | "mate" | null;
  score: number | null;
  wdl?: {
    win: number;
    draw: number;
    loss: number;
  } | null;
}

interface AnalysisResult {
  move?: string;
  activeColor?: "w" | "b";
  engineMode?: EngineMode;
  searchMode?: SearchMode;
  searchLimit?: number;
  requestedDepth?: number;
  actualDepth?: number | null;
  elapsedMs?: number;
  multiPv?: number;
  lines?: CandidateLine[];
  error?: string;
  superseded?: boolean;
}

interface EngineProfiles {
  full: string[];
  lite?: string[];
}

interface QueuedAnalysisTask {
  fen: string;
  settings: NormalizedAnalysisSettings;
  resolve: (analysis: AnalysisResult) => void;
  reject: (error: Error) => void;
  lines?: Map<number, CandidateLine>;
  timeoutId?: number;
  startedAt?: number;
  superseded?: boolean;
}

interface ExtensionApi {
  raw: any;
  runtime: {
    getURL(path: string): string;
    onMessage: any;
    sendMessage<T = any>(message: any): Promise<T>;
  };
  storage: {
    local: {
      get<T = any>(keys?: string | string[] | Record<string, any>): Promise<T>;
      set(items: Record<string, any>): Promise<void>;
    };
  };
  tabs: {
    query(queryInfo: Record<string, any>): Promise<any[]>;
    sendMessage<T = any>(tabId: number, message: any): Promise<T>;
  };
}

interface StockfishAnalyzerInstance {
  analyzeFen(fen: string, options?: AnalysisSettings): Promise<AnalysisResult>;
}

interface StockfishAnalyzerConstructor {
  new (engineProfiles: EngineProfiles | string[]): StockfishAnalyzerInstance;
}

declare const chrome: any;
declare const browser: any;
declare const extensionAPI: ExtensionApi;
declare const StockfishAnalyzer: StockfishAnalyzerConstructor;
