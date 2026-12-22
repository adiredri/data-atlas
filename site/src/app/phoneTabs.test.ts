import { describe, expect, it } from 'vitest';
import { AREA_BY_ID, PHONE_TAB_ITEMS, TAB_ITEMS, phoneTabOf } from './areas';
import { registry } from './features';
import { TAB_ROOTS } from './transition';

describe('phone tab bar', () => {
  it('ends with "more" and leaves the iPad bar as it was', () => {
    expect(PHONE_TAB_ITEMS.map((t) => t.label)).toEqual(['בית', 'מסלול', 'זירה', 'מילון', 'עוד']);
    expect(TAB_ITEMS.map((t) => t.label)).toEqual(['בית', 'מסלול', 'זירה', 'מילון', 'חשבון']);
  });

  it('keeps exactly the pages of its tabs mounted, and each of them is a route', () => {
    expect([...TAB_ROOTS].sort()).toEqual(PHONE_TAB_ITEMS.map((t) => t.to).sort());
    for (const path of TAB_ROOTS) expect(registry.routes.some((r) => r.path === path), path).toBe(true);
  });

  it('marks a tab for every area', () => {
    expect(phoneTabOf('sql')).toBe('path');
    expect(phoneTabOf('arena')).toBe('arena');
    expect(phoneTabOf('org')).toBe('more');
    expect(phoneTabOf(null)).toBe('more');
    const tabs = new Set(PHONE_TAB_ITEMS.map((t) => t.id));
    for (const id of AREA_BY_ID.keys()) expect(tabs.has(phoneTabOf(id)), id).toBe(true);
  });
});
