import { describe, expect, it } from 'vitest';
import { PRESETS, layoutDiagram, lineDiff, parseDiagram } from './diagram-from-text';

describe('diagram-from-text', () => {
  it('parses nodes, labels, chains and edge labels', () => {
    const p = parseDiagram('flowchart LR\n  A["Agency\\nsystem"] --> B[("Raw")]\n  B -->|"daily"| C --> D\n  %% a comment\n  D -.-> A');
    expect(p.errors).toEqual([]);
    expect(p.dir).toBe('LR');
    expect(p.nodes.map((n) => n.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(p.nodes[0]?.label).toBe('Agency\nsystem');
    expect(p.nodes[1]?.label).toBe('Raw');
    expect(p.edges).toEqual([
      { from: 'A', to: 'B' },
      { from: 'B', to: 'C', label: 'daily' },
      { from: 'C', to: 'D' },
      { from: 'D', to: 'A' },
    ]);
  });

  it('reports a wrong header and an unreadable line, and lists skipped lines', () => {
    const bad = parseDiagram('sequenceDiagram\nA->>B: hi');
    expect(bad.errors[0]?.line).toBe(1);
    const p = parseDiagram('graph TD\nA --> B\nsubgraph X\nA --> ???\nend');
    expect(p.dir).toBe('TB');
    expect(p.skipped.map((s) => s.line)).toEqual([3, 5]);
    expect(p.errors.map((e) => e.line)).toEqual([4]);
  });

  it('puts sources first, follows the direction and survives a cycle', () => {
    const lr = layoutDiagram(parseDiagram('flowchart LR\nA --> B --> C\nC --> A'));
    const x = (id: string) => lr.nodes.find((n) => n.id === id)?.x ?? -1;
    expect(x('A')).toBeLessThan(x('B'));
    expect(x('B')).toBeLessThan(x('C'));
    const tb = layoutDiagram(parseDiagram('flowchart TD\nA --> B'));
    const y = (id: string) => tb.nodes.find((n) => n.id === id)?.y ?? -1;
    expect(y('A')).toBeLessThan(y('B'));
    expect(lr.edges.length).toBe(3);
    expect(lr.width).toBeGreaterThan(0);
  });

  it('counts a one-line change as one added and one removed line', () => {
    expect(lineDiff('a\nb\nc', 'a\nb\nc').added).toBe(0);
    expect(lineDiff('a\nb\nc', 'a\nb\nd')).toEqual({ added: 1, removed: 1 });
    expect(lineDiff('a', 'a\nb')).toEqual({ added: 1, removed: 0 });
  });

  it('draws both presets without errors', () => {
    PRESETS.forEach((p) => {
      const parsed = parseDiagram(p.text);
      expect(parsed.errors).toEqual([]);
      expect(layoutDiagram(parsed).nodes.length).toBe(parsed.nodes.length);
    });
  });
});
