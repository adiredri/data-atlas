import { useRef, useState } from 'react';
import { Layers, ListTree } from 'lucide-react';
import { Block } from './Block';
import { FieldRow } from '@/ui/FieldRow';
import { FilterGroup, InnerSideMenu } from '@/ui/InnerSideMenu';
import { FlowGrid, Panel, WindowPane } from '@/ui/Panel';
import { InfoTip } from '@/ui/InfoTip';
import { SwitchRow } from '@/ui/SwitchRow';

/** The round 4 desktop building blocks, live: containers, the second side menu, form rows, the (i) tip and the switch row. */
export function Round4Demo() {
  const root = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(true);
  const [name, setName] = useState('');
  return (
    <Block
      id="round4"
      n={20}
      title="תפריט צד פנימי, מכולות, שורות טופס"
      names="InnerSideMenu · FilterGroup · WindowPane · Panel · FlowGrid · FieldRow · InfoTip · SwitchRow"
      spec={[
        ['תפריט צד פנימי', 'אקורדיון עם חיצים, הסינון בראש התפריט בקבוצות, סימון הקטע הפעיל לפי הגלילה, כפתור כיווץ כמו בסרגל הראשי. המצב נשמר.'],
        ['מכולות', 'Panel בגובה התוכן שלו, FlowGrid זורם כמו פאזל (כרטיס לא גדל בגלל שכן). WindowPane: מגובה החלון, התפריט והתוכן גוללים לבד.'],
        ['טפסים', 'התווית בצד ההתחלה והשדה באותה שורה כשהמכולה רחבה מ-30rem, אחרת התווית מעל. הסבר ארוך נכנס ל-(i).'],
      ]}
    >
      <div className="h-96 overflow-hidden rounded-lg border border-bd">
        <WindowPane
          className="h-full! min-h-0! mb-0! p-2"
          contentRef={root}
          bare
          menu={
            <InnerSideMenu
              id="gallery-demo"
              label="תפריט לדוגמה"
              scrollRoot={root}
              items={[
                { id: 'demo-a', label: 'ראשון', icon: <Layers />, children: [{ id: 'demo-a1', label: 'תת-קטע' }] },
                { id: 'demo-b', label: 'שני', icon: <ListTree />, badge: 3 },
              ]}
              filters={
                <FilterGroup title="סינון" defaultOpen>
                  <p className="m-0 text-sm text-t2">כאן יושבים המסננים</p>
                </FilterGroup>
              }
            />
          }
        >
          <div className="grid gap-4 p-1">
            <div data-spy="demo-a" className="grid gap-4">
              <FlowGrid min="14rem">
                <Panel title="כרטיס קצר" info="הסבר ארוך נכנס כאן.">קצר</Panel>
                <Panel title="כרטיס ארוך">
                  <p className="m-0">שורה</p>
                  <p className="m-0">שורה</p>
                  <p className="m-0">שורה</p>
                </Panel>
              </FlowGrid>
              <span data-spy="demo-a1" />
            </div>
            <div data-spy="demo-b" className="grid min-h-72 content-start gap-3">
              <Panel title="טופס">
                <div className="grid gap-3">
                  <FieldRow label="שם משתמש" htmlFor="r4-name" hint="3 עד 20 תווים">
                    <input id="r4-name" value={name} onChange={(e) => setName(e.target.value)} className="h-ctl w-full rounded-sm border border-bd bg-s1 px-3" />
                  </FieldRow>
                  <SwitchRow id="r4-sw" label="התראות" hint="נשלחות רק ביום" checked={on} onCheckedChange={setOn} />
                  <InfoTip label="דוגמה">עוד הסבר</InfoTip>
                </div>
              </Panel>
            </div>
          </div>
        </WindowPane>
      </div>
    </Block>
  );
}
