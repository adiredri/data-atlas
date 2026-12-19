import { useState } from 'react';
import { useLocation } from 'react-router';
import { Check, ChevronDown, ClipboardList, Copy, Download, Eye } from 'lucide-react';
import { Button, IsoNode, useDevice } from '@/ui';
import { Panel } from '@/ui/Panel';
import { LessonHtml } from '@/content/LessonHtml';
import { Frame, Section } from './OrgFrame';
import { DetailHead, ShellData, SideList, SideRow } from './OrgWindow';
import { useTemplates } from './data';
import { downloadName } from './lib';
import type { Template } from './types';

function download(t: Template): void {
  const url = URL.createObjectURL(new Blob([t.md], { type: 'text/markdown;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadName(t.id);
  a.click();
  URL.revokeObjectURL(url);
}

function TemplateCard({ t }: { t: Template }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(t.md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <article id={t.id} className="grid min-w-0 content-start gap-3 rounded-lg border border-bd bg-s1 p-4">
      <div className="grid gap-0.5">
        <h2 className="text-md font-semibold"><IsoNode>{t.title_he}</IsoNode></h2>
        <p className="text-sm text-t2"><IsoNode>{t.purpose}</IsoNode></p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" icon={<Download />} onClick={() => download(t)}>הורדה כ־Markdown</Button>
        <Button size="sm" variant="quiet" icon={copied ? <Check /> : <Copy />} onClick={copy}>{copied ? 'הועתק' : 'העתקה'}</Button>
      </div>
      {/* a framed preview: a header bar that is the toggle, a rule, then the document on its own paper */}
      <details className="group min-w-0 overflow-hidden rounded-md border border-t3 bg-s1">
        <summary className="flex min-h-ctl cursor-pointer list-none items-center justify-between gap-2 bg-s2 px-3 py-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          תצוגה מקדימה
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="min-w-0 border-t border-t3 p-3">
          <LessonHtml html={t.html} />
        </div>
      </details>
    </article>
  );
}

export default function TemplatesPage() {
  const state = useTemplates();
  const device = useDevice();
  if (device !== 'phone') return <TemplatesWindow state={state} />;
  return (
    <Frame title="תבניות למסמכים" lead="תבניות מוכנות בעברית: אפיון מוצר דאטה, מסמך תכנון, ADR, runbook, תחקיר ועוד. מורידים, ממלאים ומתאימים." state={state}>
      {(templates) => (
        <Section id="tpl" title={`${templates.length} תבניות`} hint="הקבצים נשמרים כ־Markdown, כך שאפשר להדביק אותם בכל מסמך או בריפו.">
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {templates.map((t) => (
              <TemplateCard key={t.id} t={t} />
            ))}
          </div>
        </Section>
      )}
    </Frame>
  );
}

/** From 1024px (round 4, W5): the templates are a list in the side menu; the picked one is shown whole beside it. */
function TemplatesWindow({ state }: { state: ReturnType<typeof useTemplates> }) {
  const { hash } = useLocation();
  const [pick, setPick] = useState<string | null>(hash.slice(1) || null);
  const [copied, setCopied] = useState(false);
  return (
    <ShellData
      state={state}
      section="templates"
      title="תבניות למסמכים"
      lead="תבניות מוכנות בעברית: אפיון מוצר דאטה, מסמך תכנון, ADR, runbook, תחקיר ועוד. מורידים, ממלאים ומתאימים. הקבצים נשמרים כ־Markdown, כך שאפשר להדביק אותם בכל מסמך או בריפו."
      contentLabel="התבנית"
    >
      {(templates) => {
        const idx = Math.max(0, templates.findIndex((x) => x.id === pick));
        const t = templates[idx];
        const copy = async () => {
          if (!t) return;
          try {
            await navigator.clipboard.writeText(t.md);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
          }
        };
        return {
          list: (
            <SideList label="תבניות" count={`${templates.length} תבניות`}>
              {templates.map((x, i) => (
                <li key={x.id}>
                  <SideRow on={i === idx} onClick={() => setPick(x.id)} icon={<ClipboardList />} tone={i} title={x.title_he} />
                </li>
              ))}
            </SideList>
          ),
          content: t ? (
            <article key={t.id} id={t.id} className="grid min-w-0 gap-4 pe-1">
              <DetailHead
                icon={<ClipboardList />}
                tone={idx}
                title={t.title_he}
                actions={
                  <>
                    <Button size="sm" variant="secondary" icon={<Download />} onClick={() => download(t)}>הורדה כ־Markdown</Button>
                    <Button size="sm" variant="quiet" icon={copied ? <Check /> : <Copy />} onClick={copy}>{copied ? 'הועתק' : 'העתקה'}</Button>
                  </>
                }
              >
                <p className="m-0 max-w-prose text-md text-t2"><IsoNode>{t.purpose}</IsoNode></p>
              </DetailHead>
              <Panel title="תצוגה מקדימה" icon={<Eye />}>
                <LessonHtml html={t.html} />
              </Panel>
            </article>
          ) : null,
        };
      }}
    </ShellData>
  );
}
