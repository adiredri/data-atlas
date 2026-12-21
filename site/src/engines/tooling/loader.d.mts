export const TOOLING_MODULES: string[];
export function toolingImports(code: string | null | undefined): string[];
export function needsTimezones(code: string | null | undefined): boolean;
export function loadTooling(
  py: unknown,
  modules: string[],
  io: {
    readIndex: () => Promise<{ wheels: string[]; needs?: Record<string, string[]> }>;
    readWheel: (file: string) => Promise<Uint8Array>;
    progress?: (p: { phase: string; label?: string }) => void;
  },
  state: { unpacked: boolean; loaded: Set<string> },
): Promise<void>;
