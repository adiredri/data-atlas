import { describe, expect, it, vi } from 'vitest';

vi.mock('@/content/client', () => {
  const terms = [{ id: 'postmortem', aliases: ['blameless-postmortem', 'תחקיר'] }];
  return {
    content: {
      item: vi.fn(async (_area: string, id: string) => terms.find((t) => t.id === id)),
      all: vi.fn(async () => terms),
    },
  };
});

import { loadTerm } from './data';

describe('loadTerm', () => {
  it('finds an entry by id', async () => {
    expect((await loadTerm('postmortem'))?.id).toBe('postmortem');
  });
  it('opens the entry an old id was merged into', async () => {
    expect((await loadTerm('blameless-postmortem'))?.id).toBe('postmortem');
  });
  it('returns undefined for an unknown id', async () => {
    expect(await loadTerm('no-such-term')).toBeUndefined();
  });
});
