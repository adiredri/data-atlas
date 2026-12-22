import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Panel } from '@/ui/Panel';
import { STAGES } from '@/features/lesson/curriculum';
import { content } from '@/features/lesson/content';
import { useAsync } from '@/features/lesson/hooks';
import { mergeModules } from '@/features/lesson/order';
import { ResetButton } from '@/features/lesson/ResetProgress';

const SELECT = 'h-ctl w-full min-w-0 flex-1 rounded-sm border border-bd bg-s1 px-3 text-base text-t1 focus-visible:outline-2';

/**
 * "Manage my progress" (content2 UI3): start over with one chapter, one stage of the path, or everything. Every reset asks first and
 * can be undone from the toast right after it. The lesson page, the chapter and the academies have their own buttons for their scope.
 */
export function ResetCenter() {
  const res = useAsync(() => content.modules(), 'modules');
  const modules = useMemo(() => (res.status === 'ready' ? mergeModules(res.data).filter((m) => m.built && m.lessons.length > 0) : []), [res]);
  const [moduleId, setModuleId] = useState('');
  const [stageId, setStageId] = useState('');
  const mod = modules.find((m) => m.id === moduleId);
  const stage = STAGES.find((s) => s.id === stageId);
  const stageIds = useMemo(() => modules.filter((m) => m.stage === stageId).flatMap((m) => m.lessons.map((l) => l.id)), [modules, stageId]);
  const allIds = useMemo(() => modules.flatMap((m) => m.lessons.map((l) => l.id)), [modules]);

  return (
    <Panel
      title="ניהול ההתקדמות"
      icon={<RotateCcw />}
      tone="navy"
      info="שיעור הופך ל'הושלם' רק כשלוחצים 'סמן כהושלם' בסוף השיעור. כאן אפשר להתחיל מחדש פרק, שלב או הכול. כל איפוס מבקש אישור, ואפשר לבטל אותו מההודעה שמופיעה מיד אחריו. תרגילים, הערות, נקודות ויומן הלמידה לא משתנים."
      infoLabel="מה האיפוס עושה"
      bodyClassName="grid grid-cols-[minmax(0,1fr)] gap-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 basis-64 items-center gap-2 text-sm font-semibold">
          <span className="shrink-0">פרק</span>
          <select className={SELECT} value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
            <option value="">בחרו פרק</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title_he}
              </option>
            ))}
          </select>
        </label>
        {mod ? <ResetButton scope={{ name: `הפרק ${mod.title_he}`, lessonIds: mod.lessons.map((l) => l.id) }} label="איפוס הפרק" /> : <ResetButton scope={{ name: 'פרק', lessonIds: [] }} label="איפוס הפרק" />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 basis-64 items-center gap-2 text-sm font-semibold">
          <span className="shrink-0">שלב</span>
          <select className={SELECT} value={stageId} onChange={(e) => setStageId(e.target.value)}>
            <option value="">בחרו שלב</option>
            {STAGES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.he}
              </option>
            ))}
          </select>
        </label>
        <ResetButton scope={{ name: stage ? `שלב ${stage.he}` : 'שלב', lessonIds: stageIds }} label="איפוס השלב" />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-bd pt-3">
        <span className="min-w-0 flex-1 basis-64 text-sm text-t2">להתחיל את כל המסלול מחדש: כל השיעורים, כולל האקדמיות.</span>
        <ResetButton scope={{ name: 'כל ההתקדמות בשיעורים', lessonIds: allIds }} label="איפוס הכול" variant="secondary" />
      </div>
    </Panel>
  );
}
