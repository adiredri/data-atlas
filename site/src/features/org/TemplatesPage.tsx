import { useState } from 'react';
import { useLocation } from 'react-router';
import { Check, ChevronDown, ClipboardList, Copy, Download, Eye, Lightbulb, ListChecks } from 'lucide-react';
import { Button, IsoNode, useDevice } from '@/ui';
import { ListRail } from '@/ui/ListRail';
import { LessonHtml } from '@/content/LessonHtml';
import { Frame, Section } from './OrgFrame';
import { PaneHeader } from '@/ui/PaneHeader';
import { Box, Lines, ShellData, toneAt } from './OrgWindow';
import { useTemplates } from './data';
import { downloadName } from './lib';
import type { Template } from './types';

/** What every template asks of the person who fills it (the templates carry no tips of their own). */
const TIPS = ['להתחיל במה שהוא כבר ברור', 'חסם? לכתוב אותו בשורה אחת ולבקש עזרה ברורה', 'לשמור את המסמך בריפו, ליד הקוד שהוא מתאר'];
const STEPS = ['להעתיק או להוריד את הקובץ', 'למלא כל סעיף, גם בשורה אחת', 'לשמור אותו כ־Markdown ולשתף עם הצוות'];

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

/** From 1024px (round 8, T5): the templates are a list in rail 3; the picked one is shown whole beside it. */
function TemplatesWindow({ state }: { state: ReturnType<typeof useTemplates> }) {
  const { hash } = useLocation();
  const [pick, setPick] = useState<string | null>(hash.slice(1) || null);
  const [copied, setCopied] = useState(false);
  return (
    <ShellData state={state} section="templates" title="תבניות" contentLabel="התבנית">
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
          bar: t ? { label: t.title_he, crumbs: [{ label: 'תבניות', to: '/org/templates' }] } : undefined,
          rail: (
            <ListRail
              id="org-templates"
              label="תבניות"
              searchable
              width="17rem"
              activeId={t?.id}
              onSelect={setPick}
              items={templates.map((x, i) => ({ id: x.id, label: x.title_he, sub: x.title_en, icon: <ClipboardList />, tone: toneAt(i) }))}
            />
          ),
          content: t ? (
            <article key={t.id} id={t.id} className="grid min-w-0 content-start gap-3">
              <PaneHeader
                as="h2"
                icon={<ClipboardList />}
                tone={toneAt(idx)}
                title={t.title_he}
                sub={<IsoNode>{t.purpose}</IsoNode>}
                action={
                  <>
                    <Button size="sm" variant="secondary" icon={copied ? <Check /> : <Copy />} onClick={copy}>{copied ? 'הועתק' : 'להעתיק'}</Button>
                    <Button size="sm" variant="outline" icon={<Download />} onClick={() => download(t)}>להוריד</Button>
                  </>
                }
              />
              {/* two columns (round 9): the template on its own paper beside why and how to use it */}
              <div className="grid min-w-0 items-start gap-3 @container lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Box title="התבנית" icon={<Eye />} tone="navy" className="min-w-0">
                  <LessonHtml html={t.html} />
                </Box>
                <div className="grid min-w-0 gap-3">
                  <Box title="איך משתמשים" icon={<ListChecks />} tone="green"><Lines items={STEPS} numbered /></Box>
                  <Box title="טיפים" icon={<Lightbulb />} tone="yellow"><Lines items={TIPS} /></Box>
                </div>
              </div>
            </article>
          ) : null,
        };
      }}
    </ShellData>
  );
}
