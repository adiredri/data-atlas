export interface WheelsConfig {
  pyodidePackages: string[];
  /** Pyodide packages to load per imported module (tooling pack). */
  needs?: Record<string, string[]>;
  files: Record<string, string>;
}
export function parseWheelName(file: string): { name: string; version: string };
export function prepareWheels(
  cfg: WheelsConfig,
  dest: string,
  opts?: { cacheDir?: string | undefined; log?: (m: string) => void },
): Promise<{ files: Record<string, number>; index: { pyodidePackages: string[]; wheels: string[]; needs?: Record<string, string[]> } }>;
