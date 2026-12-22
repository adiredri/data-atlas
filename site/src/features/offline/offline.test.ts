import { afterEach, describe, expect, it } from 'vitest';
import type { Manifest } from '@/features/lesson/types';
import { storedUserId } from '@/platform/auth/offline';
import { swSwitch } from './sw';
import { warmList } from './warm';

const file = (name: string) => ({ name, hash: 'h1', bytes: 1 });
const manifest: Manifest = {
  version: 1,
  commit: 'c',
  domains: [],
  areas: {
    modules: { count: 1, files: [file('modules-1.json')], lookup: {} },
    path: { count: 2, files: [file('path-1.json'), file('path-2.json')], lookup: { a: 'path-1.json', b: 'path-2.json' } },
    problems: { count: 1, files: [file('problems-1.json')], lookup: {} },
  },
};

afterEach(() => localStorage.clear());

describe('offline copy', () => {
  it('keeps the manifest, the whole areas and only the chunks of the next lessons', () => {
    expect(warmList(manifest, ['b', 'unknown'])).toEqual(['/content/manifest.json', '/content/modules-1.json?v=h1', '/content/path-2.json?v=h1']);
  });

  it('reads the ?sw switch', () => {
    expect(swSwitch('?sw=off')).toBe('off');
    expect(swSwitch('?a=1&sw=on')).toBe('on');
    expect(swSwitch('?sw=1')).toBeNull();
  });

  it('knows who is signed in from the stored session only', () => {
    expect(storedUserId()).toBeNull();
    localStorage.setItem('atlas.auth', 'not json');
    expect(storedUserId()).toBeNull();
    localStorage.setItem('atlas.auth', JSON.stringify({ user: { id: 'u1' } }));
    expect(storedUserId()).toBe('u1');
  });
});
