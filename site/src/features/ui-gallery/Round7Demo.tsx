import { useRef, useState } from 'react';
import { BarChart3, BookOpen, Building2, Calendar, Code2, Database, RefreshCw, FileText, Layers, ListTree, MessagesSquare, Route, Target, Trophy, Users } from 'lucide-react';
import { Block } from './Block';
import { InnerSideMenu } from '@/ui/InnerSideMenu';
import { ListRail, RailPane } from '@/ui/ListRail';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { CardRow, IconCard, SectionHead, StatCard } from '@/ui/IconCard';
import { Panel } from '@/ui/Panel';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { EntryHeader } from '@/ui/EntryHeader';
import { TopTabs } from '@/ui/TopTabs';
import { ChipBar } from '@/ui/ChipBar';

const TABS = ['overview', 'review', 'weak'] as const;
const LEVELS = ['קל', 'בינוני', 'קשה'] as const;

/** The round 7 shared pieces, live: a menu without a title, a third rail, the filter bar on top of the content, centred cards. */
export function Round7Demo() {
  const content = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState('m1');
  const [lang, setLang] = useState<string[]>([]);
  const [level, setLevel] = useState<string[]>([]);
  const [tab, setTab] = useState<string>('overview');
  const [dept, setDept] = useState('all');
  const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const count = lang.length + level.length;
  return (
    <Block
      id="round7"
      n={21}
      title="סרגל סינון, מסילה שלישית, כרטיסים ממורכזים"
      names="FilterBar · FilterField · ToggleChip · ListRail · RailPane · IconCard · StatCard · CardRow · SectionHead · Button outline"
      spec={[
        ['בלי כותרות בתפריטים', 'כותרת הדף רק בסרגל העליון. התפריט הפנימי והמסילה לא מציירים כותרת; השם שלהם נשמע רק לקורא מסך.'],
        ['סינון מעל התוכן', 'FilterBar נדבק לראש התוכן, מתקפל לשורה אחת או מוסתר לכפתור קטן. המצב נשמר. התפריט הצדדי מחזיק רק את הרשימה.'],
        ['תפריטים זהים', 'גוררים את הקצה כדי לשנות רוחב (לחיצה כפולה מחזירה), כיווץ ופתיחה ברוחב חלק, חץ סגור פונה הצידה ופתוח למטה. גלילה דקה בצד ההתחלה.'],
        ['כרטיסים', 'אייקון באמצע למעלה, כותרת מתחת, טקסט בשורה הבאה. כרטיסים בשורה באותו גודל; כרטיס מספר ממורכז.'],
      ]}
    >
      <div className="h-120 overflow-hidden rounded-lg border border-bd">
        <RailPane
          className="h-full! min-h-0! mb-0! ms-0! mt-0!"
          contentRef={content}
          bare
          menu={
            <InnerSideMenu
              id="gallery-r7"
              label="אזור לדוגמה"
              width="14rem"
              items={[
                { id: 'r7-a', label: 'פגישות', icon: <Calendar /> },
                { id: 'r7-b', label: 'מסמכים', icon: <FileText />, children: [{ id: 'r7-b1', label: 'אפיון' }, { id: 'r7-b2', label: 'סיכום' }] },
                { id: 'r7-c', label: 'מסע בקשה', icon: <Route /> },
              ]}
              activeId="r7-a"
              onSelect={() => undefined}
            />
          }
          rail={
            <ListRail
              id="gallery-r7-rail"
              label="סוגי פגישות"
              width="15rem"
              searchable
              activeId={pick}
              onSelect={setPick}
              items={[
                { id: 'm1', label: 'דיילי', sub: '15 דקות, כל בוקר', icon: <MessagesSquare /> },
                { id: 'm2', label: 'תכנון ספרינט', sub: 'פעם בשבועיים', icon: <ListTree /> },
                { id: 'm3', label: 'רטרו', sub: 'מה עבד ומה לא', icon: <Layers /> },
                { id: 'm4', label: 'סקירת ארכיטקטורה', sub: 'החלטות קשות להפיכה', icon: <BookOpen />, badge: 2 },
              ]}
            />
          }
          filters={
            <FilterBar id="gallery-r7" count={count} onClear={() => (setLang([]), setLevel([]))} summary={[...lang, ...level].join(' · ') || undefined} end={<span className="text-sm text-t2 tabular-nums">24 תוצאות</span>}>
              <FilterField label="שפה">
                {['SQL', 'Python', 'Git'].map((l) => (
                  <ToggleChip key={l} pressed={lang.includes(l)} onPressedChange={() => setLang(flip(lang, l))}>
                    {l}
                  </ToggleChip>
                ))}
              </FilterField>
              <FilterField label="רמה">
                {LEVELS.map((l) => (
                  <ToggleChip key={l} pressed={level.includes(l)} onPressedChange={() => setLevel(flip(level, l))}>
                    {l}
                  </ToggleChip>
                ))}
              </FilterField>
            </FilterBar>
          }
        >
          <div className="grid gap-4">
            <CardRow cols={3} label="רמות קושי">
              <StatCard value={12} label="קל" />
              <StatCard value="7" label="בינוני" />
              <StatCard value="3" label="קשה" />
            </CardRow>
            <CardRow min="12rem">
              <IconCard icon={<Target />} tone="red" title="זירה">מאות בעיות עם הרצה בדפדפן</IconCard>
              <IconCard icon={<Users />} tone="green" title="חברים">צ׳אט, אתגרים ודירוג</IconCard>
              <IconCard icon={<Trophy />} tone="orange" title="אתגר שבועי" footer={<Chip tone="level">חדש</Chip>}>
                שלוש שאלות עד יום חמישי
              </IconCard>
            </CardRow>
            <Panel>
              <div className="grid gap-3">
                <SectionHead title="מתי משתמשים" icon={<BookOpen />} />
                <p className="m-0 text-sm text-t2">כותרת קטע בתוך מכולה, באותו מראה בכל האתר.</p>
                <SectionHead title="מופיע בשיעורים" icon={<ListTree />} actions={<Button size="sm" variant="outline">לכל השיעורים</Button>} />
                <div className="flex flex-wrap gap-1.5">
                  <Chip>ענן</Chip>
                  <Chip>עיבוד</Chip>
                  <Chip tone="ok" mark>הושלם</Chip>
                </div>
              </div>
            </Panel>
          </div>
        </RailPane>
      </div>
      <div className="mt-4 grid gap-3">
        <TopTabs
          label="לשוניות לדוגמה"
          value={tab}
          onChange={setTab}
          sticky={false}
          items={[
            { id: TABS[0], label: 'סקירה', icon: <BarChart3 /> },
            { id: TABS[1], label: 'חזרה יומית', icon: <RefreshCw /> },
            { id: TABS[2], label: 'נקודות חולשה', icon: <Target /> },
          ]}
          end={<span className="text-sm text-t2">30 הימים האחרונים</span>}
        />
        <ChipBar
          label="מחלקות לדוגמה"
          value={dept}
          onChange={setDept}
          sticky={false}
          items={[
            { id: 'all', label: 'הכול', icon: <Building2 />, tone: 'navy' },
            { id: 'data', label: 'דאטה', icon: <Database />, tone: 'blue' },
            { id: 'dev', label: 'פיתוח', icon: <Code2 />, tone: 'indigo' },
          ]}
        />
        <EntryHeader
          icon={<Database />}
          tone="teal"
          title="Delta Lake"
          subtitle="שכבת טבלאות אמינה מעל קבצי Parquet"
          tags={
            <>
              <Chip>אחסון ופורמטים</Chip>
              <Chip tone="level">בינוני</Chip>
            </>
          }
        />
      </div>
    </Block>
  );
}
