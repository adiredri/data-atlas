import { expect, test, type APIRequestContext } from '@playwright/test';
import { ready, useLocalFonts } from './helpers';

/*
  Content2 UI1, item 4: the header card of a term (mark, names, definition, aliases, tags, actions) holds for the hardest terms
  of the glossary. The 30 worst cases are picked from the built glossary itself: the longest English names, the longest Hebrew
  names and the terms with the most and the longest aliases (and none of them has a logo, so they all show the fallback mark).
  For each, at phone, tablet, laptop and desktop widths: nothing sticks out of the card, the page never scrolls sideways, and the
  mark, the text block and the tags do not overlap each other.
*/

interface Item {
  id: string;
  he: string;
  en: string;
  aliases: string[];
  icon: unknown;
}

async function glossary(request: APIRequestContext): Promise<Item[]> {
  const manifest = await (await request.get('/content/manifest.json')).json();
  const files: Array<{ name: string }> = manifest.areas.glossary.files;
  const parts = await Promise.all(files.map(async (f) => (await (await request.get(`/content/${f.name}`)).json()).items as Item[]));
  return parts.flat();
}

/** The worst terms by four measures, taken in turn until there are 30 different ones, in a stable order. */
function hardest(all: Item[]): Item[] {
  const by = (score: (t: Item) => number) => [...all].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const lists = [by((t) => t.en.length), by((t) => t.he.length), by((t) => t.aliases.join(' · ').length), by((t) => t.aliases.length)];
  const picked = new Map<string, Item>();
  for (let i = 0; picked.size < 30 && i < all.length; i++) for (const l of lists) if (picked.size < 30 && l[i]) picked.set(l[i]!.id, l[i]!);
  return [...picked.values()];
}

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
});

for (const vp of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]) {
  test(`the term header holds for the 30 hardest terms at ${vp.name} (${vp.width}px)`, async ({ page, request }) => {
    test.setTimeout(180_000);
    const terms = hardest(await glossary(request));
    expect(terms.length).toBe(30);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const problems: string[] = [];
    for (const t of terms) {
      await page.goto(`/term/${t.id}`);
      await ready(page);
      // a phone draws its own header (ADR 0038): the mark and meaning, the pronunciation buttons and the tags
      const head = page.locator(vp.name === 'phone' ? '[data-term-head]' : '.entry-head header').first();
      await expect(head).toBeVisible();
      const r = await head.evaluate((h) => {
        const hb = h.getBoundingClientRect();
        const rect = (e: Element) => e.getBoundingClientRect();
        const inside = (b: DOMRect) => b.left >= hb.left - 1 && b.right <= hb.right + 1 && b.top >= hb.top - 1 && b.bottom <= hb.bottom + 1;
        const escaped = [...h.querySelectorAll('*')]
          .filter((e) => rect(e).width > 0 && !inside(rect(e)))
          .map((e) => `${e.tagName.toLowerCase()} "${(e.textContent ?? '').trim().slice(0, 24)}"`);
        // text that is cut off: a block whose content is wider than its box
        const cut = [...h.querySelectorAll('h1, p, span, button')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => `${e.tagName.toLowerCase()} "${(e.textContent ?? '').trim().slice(0, 24)}"`);
        // the boxes that must not touch each other: the mark, the text block, the tags/actions group, the alias tags, the chips
        const boxes: Array<{ name: string; b: DOMRect }> = [...h.children].map((c, i) => ({ name: `child ${i}`, b: rect(c) }));
        h.querySelectorAll('[data-chip], button').forEach((e, i) => boxes.push({ name: `control ${i} "${(e.textContent ?? '').trim().slice(0, 16)}"`, b: rect(e) }));
        h.querySelectorAll('[data-alias]').forEach((e, i) => boxes.push({ name: `alias ${i}`, b: rect(e) }));
        const overlaps: string[] = [];
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i]!.b;
            const c = boxes[j]!.b;
            const w = Math.min(a.right, c.right) - Math.max(a.left, c.left);
            const hgt = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
            const nested = (x: DOMRect, y: DOMRect) => x.left <= y.left + 1 && x.right >= y.right - 1 && x.top <= y.top + 1 && x.bottom >= y.bottom - 1;
            if (w > 1.5 && hgt > 1.5 && !nested(a, c) && !nested(c, a)) overlaps.push(`${boxes[i]!.name} x ${boxes[j]!.name}`);
          }
        // every line block of the text column starts on the reading side (a Latin name in its own LTR block used to sit on the other side)
        const p = h.querySelector('p');
        const rtl = getComputedStyle(h).direction === 'rtl';
        const side = (b: DOMRect) => (rtl ? b.right : b.left);
        const misaligned = p
          ? [...p.children]
              .filter((c) => c.matches('span.block'))
              .filter((c) => {
                const range = document.createRange();
                range.selectNodeContents(c);
                return Math.abs(side(range.getBoundingClientRect()) - side(p.getBoundingClientRect())) > 2;
              })
              .map((c) => `"${(c.textContent ?? '').trim().slice(0, 24)}"`)
          : [];
        const title = h.querySelector('h1')?.textContent ?? '';
        const aliasTags = h.querySelectorAll('[data-alias]').length;
        return { misaligned, title, aliasTags, escaped, cut, overlaps, pageScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, height: Math.round(hb.height) };
      });
      for (const m of r.misaligned) problems.push(`${t.id}: ${m} does not start on the reading side`);
      // a bracketed note belongs under the title, so a bracket is never alone at a line break of a long title
      if (/\([^()]+\)\s*$/.test(r.title)) problems.push(`${t.id}: the title ends in a bracketed note: ${r.title}`);
      // the aliases are separate tags, the first few shown, the rest behind a button
      if (r.aliasTags > 5) problems.push(`${t.id}: ${r.aliasTags} alias tags are shown at once`);
      if (t.aliases.length > 5) await expect(head.getByRole('button', { name: /^עוד \d+$/ })).toBeVisible();
      if (r.pageScrolls) problems.push(`${t.id}: the page scrolls sideways`);
      for (const e of r.escaped) problems.push(`${t.id}: ${e} sticks out of the header`);
      for (const e of r.cut) problems.push(`${t.id}: ${e} is cut off`);
      for (const e of r.overlaps) problems.push(`${t.id}: ${e} overlap`);
      // a header taller than the window would hide the entry under it
      if (r.height > vp.height * 0.6) problems.push(`${t.id}: the header is ${r.height}px tall`);
    }
    expect(problems).toEqual([]);
  });
}
