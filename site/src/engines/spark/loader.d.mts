export interface SparkIo {
  readIndex: () => Promise<{ pyodidePackages: string[]; wheels: string[] }>;
  readWheel: (file: string) => Promise<Uint8Array>;
  source: string;
  progress?: (p: { phase: string; label?: string }) => void;
}
export function loadSpark(py: unknown, io: SparkIo): Promise<void>;
export const SPARK_SESSION_SNIPPET: string;
