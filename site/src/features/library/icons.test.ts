import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import colour from './icons.color.json';
import mono from './icons.data.json';
import { GLYPHS } from './glyphs';

const termsDir = join(__dirname, '../../../../course/glossary/terms');

const data: Record<string, { path?: string; hex?: string; svg?: string }> = { ...mono, ...colour };
const terms = readdirSync(termsDir).map((name) => {
  const text = readFileSync(join(termsDir, name), 'utf8');
  return {
    name,
    icon: /^icon: ((?:(?:devicon|logos|vscode|lobe):)?[a-z0-9-]+)\s*$/m.exec(text)?.[1],
    glyph: /^glyph: ([a-z0-9-]+)\s*$/m.exec(text)?.[1],
  };
});

describe('the marks of the glossary', () => {
  it('holds exactly the icon slugs the glossary uses (run `npm run gen:icons` when this fails)', () => {
    const used = new Set(terms.flatMap((t) => (t.icon && t.icon !== 'null' ? [t.icon] : [])));
    expect(Object.keys(data).sort()).toEqual([...used].sort());
  });
  it('gives every term a brand mark or a chosen glyph', () => {
    expect(terms.filter((t) => (!t.icon || t.icon === 'null') && !t.glyph).map((t) => t.name)).toEqual([]);
  });
  it('can draw every glyph the glossary names', () => {
    expect(terms.filter((t) => t.glyph && !GLYPHS[t.glyph]).map((t) => t.name)).toEqual([]);
  });
  it('has a one-colour path or a safe SVG for each icon', () => {
    for (const [slug, icon] of Object.entries(data)) {
      if (icon.svg !== undefined) {
        expect(icon.svg.startsWith('<svg'), slug).toBe(true);
        expect(icon.svg, slug).not.toMatch(/<script|<foreignObject|\son\w+=|href=["'](?!#)/i);
      } else {
        expect(icon.path!.length, slug).toBeGreaterThan(10);
        expect(icon.hex, slug).toMatch(/^[0-9A-Fa-f]{6}$/);
      }
    }
  });
});
