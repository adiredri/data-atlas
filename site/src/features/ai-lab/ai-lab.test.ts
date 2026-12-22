import { describe, expect, it } from 'vitest';
import { EMPTY, EXAMPLES, checkBrief } from './brief';
import { MODELS, PRICES, cost, usd } from './cost';

const base = { model: 'claude-sonnet-5-6', inputTokens: 30_000, outputTokens: 2000, calls: 20, cacheShare: 0, batch: false };

describe('token cost', () => {
  it('prices input and output per million tokens', () => {
    const c = cost(base);
    expect(c.input).toBeCloseTo(1.2);
    expect(c.output).toBeCloseTo(0.4);
    expect(c.total).toBeCloseTo(1.6);
    expect(c.perCall).toBeCloseTo(0.08);
  });

  it('reads the cached share at the cache price and halves a batch', () => {
    const c = cost({ ...base, cacheShare: 0.9 });
    expect(c.input).toBeCloseTo(0.12);
    expect(c.cache).toBeCloseTo(0.054);
    expect(cost({ ...base, batch: true }).total).toBeCloseTo(cost(base).total / 2);
  });

  it('charges the long-prompt rates of a model that has them', () => {
    const short = cost({ ...base, model: 'claude-haiku-5-5', inputTokens: 100_000, calls: 1, outputTokens: 0 });
    const long = cost({ ...base, model: 'claude-haiku-5-5', inputTokens: 100_001, calls: 1, outputTokens: 0 });
    expect(long.total).toBeGreaterThan(short.total * 4.9);
  });

  it('matches the worked example of lesson m82-l3 (plan with Opus, build with Sonnet)', () => {
    const plan = cost({ ...base, model: 'claude-opus-5-6', inputTokens: 40_000, outputTokens: 8000, calls: 1 });
    const build = cost({ ...base, cacheShare: 25 / 30 });
    expect(plan.total).toBeCloseTo(0.32);
    expect(build.total).toBeCloseTo(0.65);
  });

  it('keeps the prices dated and formats small sums', () => {
    expect(PRICES.verified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(MODELS.map((m) => m.id)).toContain('claude-opus-5-6');
    expect(usd(0.0325)).toBe('$0.0325');
    expect(usd(1.6)).toBe('$1.60');
  });
});

describe('task brief check', () => {
  it('marks every part of an empty brief as missing', () => {
    expect(checkBrief(EMPTY).every((f) => f.level === 'missing')).toBe(true);
  });

  it.each(EXAMPLES)('finds the bad brief "$title" wanting and accepts its repair', (e) => {
    expect(checkBrief(e.bad).some((f) => f.level !== 'ok')).toBe(true);
    expect(checkBrief(e.good).filter((f) => f.level !== 'ok')).toEqual([]);
  });
});
