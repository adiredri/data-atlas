import prices from './prices.json';

/*
  Token cost arithmetic for the lesson widget `ai-token-budget`. Pure, offline; the prices and their date live in prices.json.
  Cache writes (1.25x of the input price) are not part of the estimate: the widget says so.
*/

export interface Rates {
  input: number;
  output: number;
  cacheRead: number;
}

export interface Model extends Rates {
  id: string;
  name: string;
  /** a request whose prompt is longer than this pays the `long` rates */
  longPromptOver?: number;
  long?: Rates;
}

export const PRICES = prices;
export const MODELS: Model[] = prices.models;

export interface Usage {
  model: string;
  /** input tokens of one request, cached part included */
  inputTokens: number;
  outputTokens: number;
  calls: number;
  /** share of the input that is read from the cache, 0..1 */
  cacheShare: number;
  batch: boolean;
}

export interface Cost {
  input: number;
  cache: number;
  output: number;
  total: number;
  perCall: number;
}

export function cost(u: Usage): Cost {
  const model = MODELS.find((m) => m.id === u.model) ?? MODELS[0]!;
  const rates = model.long && model.longPromptOver && u.inputTokens > model.longPromptOver ? model.long : model;
  const factor = ((u.batch ? prices.batchDiscount : 1) * u.calls) / 1_000_000;
  const share = Math.min(1, Math.max(0, u.cacheShare));
  const input = u.inputTokens * (1 - share) * rates.input * factor;
  const cache = u.inputTokens * share * rates.cacheRead * factor;
  const output = u.outputTokens * rates.output * factor;
  const total = input + cache + output;
  return { input, cache, output, total, perCall: u.calls ? total / u.calls : 0 };
}

export function usd(n: number): string {
  const digits = n !== 0 && Math.abs(n) < 0.1 ? 4 : 2;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
