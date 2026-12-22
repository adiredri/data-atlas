import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ageFromBirthDate, ageFromBirthYear, avatarUrl, clampInt, cropSource, linkError, parseBirthDate } from './profile';
import { countryName, countryOptions } from './countries';

const now = new Date('2026-12-16');
describe('profile helpers', () => {
  it('builds the public photo url only when there is a path', () => {
    expect(avatarUrl(null)).toBeNull();
    expect(avatarUrl('u1/1.webp')).toMatch(/\/storage\/v1\/object\/public\/avatars\/u1\/1\.webp$/);
  });
  it('computes age from the birth year', () => {
    expect(ageFromBirthYear(1990, now)).toBe(36);
    expect(ageFromBirthYear(null, now)).toBeNull();
  });
  it('parses the birth date from the date picker', () => {
    expect(parseBirthDate('', now)).toEqual({ value: null, year: null, error: null });
    expect(parseBirthDate('1990-05-17', now)).toEqual({ value: '1990-05-17', year: 1990, error: null });
    expect(parseBirthDate('1800-01-01', now).error).toBeTruthy();
    expect(parseBirthDate('2027-01-01', now).error).toBeTruthy();
    expect(parseBirthDate('1990-02-31', now).error).toBeTruthy();
    expect(parseBirthDate('abc', now).error).toBeTruthy();
  });
  it('counts the birthday on the day itself', () => {
    expect(ageFromBirthDate('1990-12-16', now)).toBe(36);
    expect(ageFromBirthDate('1990-12-17', now)).toBe(35);
    expect(ageFromBirthDate('', now)).toBeNull();
  });
  it('lists countries with Israel first and keeps an unknown stored code', () => {
    const list = countryOptions();
    expect(list[0]?.code).toBe('IL');
    expect(list.length).toBeGreaterThan(190);
    expect(new Set(list.map((c) => c.code)).size).toBe(list.length);
    expect(countryOptions('ZZ').some((c) => c.code === 'ZZ')).toBe(true);
    expect(countryName('IL')).toBeTruthy();
  });
  it('accepts only https links on the right host', () => {
    expect(linkError('', 'github.com')).toBeNull();
    expect(linkError('https://github.com/adiredri', 'github.com')).toBeNull();
    expect(linkError('http://github.com/x', 'github.com')).toBeTruthy();
    expect(linkError('https://evil.com/github.com', 'github.com')).toBeTruthy();
    expect(linkError('nonsense', 'linkedin.com')).toBeTruthy();
  });
  it('clamps integers', () => {
    expect(clampInt('999', 0, 60)).toBe(60);
    expect(clampInt('x', 0, 60)).toBe(0);
  });
  describe('crop', () => {
    const base = { w: 800, h: 400, view: 280, ox: 0, oy: 0 };
    it('starts with the centre square of the picture', () => {
      const c = cropSource({ ...base, zoom: 1 });
      expect(c.side).toBeCloseTo(400);
      expect(c.sx).toBeCloseTo(200);
      expect(c.sy).toBeCloseTo(0);
    });
    it('zooming in halves the cut-out and keeps it centred', () => {
      const c = cropSource({ ...base, zoom: 2 });
      expect(c.side).toBeCloseTo(200);
      expect(c.sx).toBeCloseTo(300);
      expect(c.sy).toBeCloseTo(100);
    });
    it('never lets the picture leave the circle empty', () => {
      const far = cropSource({ ...base, zoom: 1, ox: 9999, oy: 9999 });
      expect(far.sx).toBeCloseTo(0);
      expect(far.oy).toBe(0);
      const left = cropSource({ ...base, zoom: 1, ox: -9999, oy: 0 });
      expect(left.sx + left.side).toBeCloseTo(800);
      expect(cropSource({ ...base, zoom: 99 }).zoom).toBe(4);
      expect(cropSource({ ...base, zoom: 0.2 }).zoom).toBe(1);
    });
  });
});

describe('content security policy', () => {
  it('lets the browser load an uploaded picture', () => {
    const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] };
    const csp = config.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')!.value;
    const sources = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('img-src '))!.split(' ').slice(1);
    expect(sources.some((s) => s.startsWith('https://') && avatarUrl('u1/1.webp')!.startsWith(s))).toBe(true);
  });
});
