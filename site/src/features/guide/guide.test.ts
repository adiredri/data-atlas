import { describe, expect, it } from 'vitest';
import { AREAS } from '@/app/areas';
import { GUIDE, GUIDE_BY_ID } from './data';

// Every route declares the nav area it belongs to; the guide has to explain each of those areas.
const manifests = import.meta.glob<{ default: { routes: Array<{ area: string | null; path: string }> } }>('../*/manifest.ts', { eager: true });
const routeAreas = new Set(Object.values(manifests).flatMap((m) => m.default.routes.map((r) => r.area).filter((a): a is string => !!a)));

describe('site guide (course/guide/areas.yaml)', () => {
  it('has an entry for every area in the navigation', () => {
    const missing = AREAS.map((a) => a.id).filter((id) => !GUIDE_BY_ID.has(id));
    expect(missing, `add these areas to course/guide/areas.yaml: ${missing.join(', ')}`).toEqual([]);
  });

  it('has an entry for every area a route points at', () => {
    const missing = [...routeAreas].filter((id) => !GUIDE_BY_ID.has(id));
    expect(missing, `add these areas to course/guide/areas.yaml: ${missing.join(', ')}`).toEqual([]);
  });

  it('has no entry for an area that does not exist', () => {
    const known = new Set([...AREAS.map((a) => a.id), ...routeAreas]);
    expect(GUIDE.map((g) => g.id).filter((id) => !known.has(id))).toEqual([]);
  });

  it('is complete: every entry says what it is and where to start, and every link is a site path', () => {
    for (const g of GUIDE) {
      expect(g.title && g.what && g.who && g.start?.to, g.id).toBeTruthy();
      for (const l of [g.start.to, ...g.parts.map((p) => p.to)]) expect(l.startsWith('/'), `${g.id}: ${l}`).toBe(true);
    }
  });
});
