import { useState } from 'react';
import { Check, ChevronDown, Copy, Download } from 'lucide-react';
import { Button, IsoNode } from '@/ui';
import { LessonHtml } from '@/content/LessonHtml';
import { Frame, Section } from './OrgFrame';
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
