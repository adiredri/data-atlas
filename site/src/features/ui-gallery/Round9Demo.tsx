import { Map as MapIcon, Play } from 'lucide-react';
import { Block } from './Block';
import { BoxGrid, Wide } from '@/ui/BoxGrid';
import { PaneHeader } from '@/ui/PaneHeader';
import { KINDS, KindTile, type KindGroup } from '@/ui/kindTile';
import { Panel } from '@/ui/Panel';
import { Button } from '@/ui/Button';
import { ProgressRing } from '@/ui/Status';

/** The round 9 foundations, live: a pane header instead of a hero card, boxes that fill the row, one tile per kind. */
export function Round9Demo() {
  return (
    <Block
      id="round9"
      n={22}
      title="שורת כותרת, קופסאות זורמות, אריח לכל סוג"
      names="PaneHeader · BoxGrid · Wide · flowColumns · KindTile · kindStyle · lessonKind · Panel tone"
      spec={[
        ['שורת כותרת', 'שורה נמוכה אחת: אריח, כותרת, שורה אחת, טבעת או מספר בסוף ופעולה ראשית. במקום כרטיס ענק עם אייקון גדול.'],
        ['קופסאות זורמות', 'כמה עמודות שנכנסות לפי רוחב החלונית, עד מספר מרבי. הקופסאות חולקות את כל השורה, אין עמודה ריקה, וכל קופסה נגמרת איפה שהתוכן שלה נגמר.'],
        ['אריח לפי סוג', 'רשימה מרכזית אחת: שיעור לפי סוג, אקדמיה לפי צבע, טבלה לפי שכבה, משימה לפי סטטוס, החלטה לפי מצב, תפקיד לפי משפחה.'],
      ]}
    >
      <div className="grid gap-3">
        <PaneHeader
          icon={<MapIcon />}
          tone="indigo"
          title="מסלול Data Engineer"
          sub="37 מודולים, מ-BI אל הנדסת נתונים ועד ארכיטקטורה"
          meta={<ProgressRing value={42} small label="התקדמות במסלול" />}
          action={
            <Button size="sm">
              <Play aria-hidden="true" className="size-4" />
              להמשיך
            </Button>
          }
        />
        <BoxGrid cols={3} min="16rem">
          {(Object.keys(KINDS) as KindGroup[]).map((g) => (
            <Panel key={g} title={g} icon={<MapIcon />} tone="blue">
              <ul className="m-0 grid list-none gap-1.5 p-0">
                {Object.entries(KINDS[g]).map(([k, v]) => (
                  <li key={k} className="flex items-center gap-2 text-sm">
                    <KindTile group={g} kind={k} size="sm" />
                    {v.label}
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
          <Wide>
            <Panel title="קופסה רחבה">תופסת את כל השורה.</Panel>
          </Wide>
        </BoxGrid>
      </div>
    </Block>
  );
}
