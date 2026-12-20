import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import { cn } from '@/ui';
import { layoutGraph, type GEdge, type GNode } from './lib';

export interface DagNode extends GNode {
  /** one or two lines shown in the box */
  render: ReactNode;
  selected?: boolean;
  dim?: boolean;
  tone?: 'plain' | 'warn' | 'ok' | 'pri';
  /** the site path the box opens; or `onSelect` for in-page selection */
  to?: string;
  label: string;
}

const TONE = {
  plain: 'border-bd bg-s1',
  warn: 'border-warn bg-warn-s',
  ok: 'border-ok bg-ok-s',
  pri: 'border-pri bg-pri-s',
};

/**
 * A directed graph drawn as boxes (real links or buttons, so the keyboard reaches them) over SVG curves.
 * The drawing is always left-to-right in its own box; the box scrolls sideways on a phone, never the page.
 */
export function Dag({
  nodes,
  edges,
  nodeW = 200,
  nodeH = 56,
  gapX = 56,
  gapY = 14,
  label,
  onSelect,
  renderLink,
  highlight,
  bare,
}: {
  nodes: DagNode[];
  edges: GEdge[];
  nodeW?: number;
  nodeH?: number;
  gapX?: number;
  gapY?: number;
  label: string;
  onSelect?: (id: string) => void;
  renderLink?: (n: DagNode, className: string, children: ReactNode) => ReactNode;
  /** ids whose edges are drawn strong */
  highlight?: Set<string>;
  /** no border or padding of its own: the graph sits in a box that has them */
  bare?: boolean;
}) {
  const layout = useMemo(() => layoutGraph(nodes, edges, { nodeW, nodeH, gapX, gapY, pad: 8, rtl: true }), [nodes, edges, nodeW, nodeH, gapX, gapY]);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const mark = useId();
  const box = useRef<HTMLDivElement>(null);
  const selectedId = nodes.find((n) => n.selected)?.id;
  // a graph wider than its box opens centred on the chosen box, so both what feeds it and what it feeds are in view
  useEffect(() => {
    const el = box.current;
    const chosen = selectedId ? el?.querySelector<HTMLElement>('[aria-pressed="true"]') : null;
    if (!el || !chosen || el.scrollWidth <= el.clientWidth) return;
    const b = el.getBoundingClientRect();
    const c = chosen.getBoundingClientRect();
    el.scrollBy({ left: c.left + c.width / 2 - (b.left + b.width / 2), behavior: 'auto' });
  }, [selectedId, layout.width]);
  return (
    <div ref={box} role="group" aria-label={label} tabIndex={0} className={cn('max-w-full overflow-x-auto [scrollbar-width:thin]', !bare && 'rounded-lg border border-bd bg-s1 p-2')}>
      <div dir="ltr" className="relative" style={{ width: layout.width, height: layout.height }}>
        <svg aria-hidden="true" width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0 overflow-visible">
          <defs>
            {/* the arrowhead sits where the data arrives, so the direction of flow reads without colour */}
            {(['strong', 'weak'] as const).map((k) => (
              <marker key={k} id={`${mark}-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" className={k === 'strong' ? 'fill-pri' : 'fill-bd'} />
              </marker>
            ))}
          </defs>
          {layout.edges.map((e) => {
            const strong = !highlight || (highlight.has(e.from) && highlight.has(e.to));
            return <path key={`${e.from}>${e.to}`} d={e.d} fill="none" markerEnd={`url(#${mark}-${strong ? 'strong' : 'weak'})`} className={cn(strong ? 'stroke-pri' : 'stroke-bd')} strokeWidth={strong ? 1.75 : 1.25} />;
          })}
        </svg>
        {layout.nodes.map((p) => {
          const n = byId.get(p.id);
          if (!n) return null;
          const cls = cn(
            'motion-state absolute flex min-w-0 flex-col justify-center gap-0.5 rounded-md border px-3 py-1.5 text-start text-sm text-t1 no-underline transition-[box-shadow,opacity]',
            TONE[n.tone ?? 'plain'],
            n.selected && 'shadow-2 ring-2 ring-pri',
            n.dim && 'opacity-45',
            'hover:shadow-1',
          );
          const style = { left: p.x, top: p.y, width: nodeW, height: nodeH };
          const inner = <span dir="rtl" className="grid min-w-0 gap-0.5">{n.render}</span>;
          if (renderLink && n.to) return <span key={n.id} className="contents">{renderLink(n, cls, inner)}</span>;
          return (
            <button key={n.id} type="button" aria-pressed={n.selected ?? false} onClick={() => onSelect?.(n.id)} className={cls} style={style}>
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}
