import { BookOpen, Star, Target, Zap } from 'lucide-react';
import { CellLegend, Cells, CheckCell } from '@/features/arena/Cells';
import { StatStrip } from '@/ui/IconCard';
import { LINES, LINE_LABEL, LineBar, LineMeter, MapPanel } from '@/ui/MapPanel';
import { Block } from './Block';

/** The map language (UX10, ADR 0036), live: five lines, the map panel, cells that fill, a meter with a target, numbers in one strip. */
export function MapDemo() {
  return (
    <Block
      id="map"
      n={24}
      title="שפת המפה"
      names="MapPanel · LineBar · LineMeter · Station · Cells · CheckCell · CellLegend · StatStrip"
      spec={[
        ['חמישה קווים', 'צבע אומר נושא אחד בלבד: ליבה, SQL, Python, Git, ענן. ניווט, מספרים וכרטיסים רגילים נשארים שקטים.'],
        ['משטח מפה', 'רשת קואורדינטות עדינה. רק לדבר המרכזי של המסך: מפת המסלול, מצב הזירה, המוכנות לראיון.'],
        ['תאים ומדים', 'תא מלא הוא תרגיל שנפתר. מד עם סימון יעד מראה כמה חסר. ליד הצבע תמיד יש מספר או מילה.'],
      ]}
    >
      <div className="grid gap-4">
        <MapPanel label="דוגמה למשטח מפה" className="p-5">
          <ul className="m-0 grid list-none gap-3 p-0">
            {LINES.map((line, i) => (
              <li key={line} className="flex items-center gap-3">
                <LineBar line={line} />
                <span className="w-28 shrink-0 font-semibold">{LINE_LABEL[line]}</span>
                <LineMeter line={line} value={20 + i * 15} target={70} label={`התקדמות ב${LINE_LABEL[line]}`} className="flex-1" />
              </li>
            ))}
          </ul>
        </MapPanel>
        <div className="grid gap-2 rounded-xl border border-bd bg-s1 p-4">
          <div className="flex items-center gap-2">
            <CheckCell line="sql" solved />
            <CheckCell line="sql" solved={false} />
          </div>
          <Cells line="sql" total={24} solved={9} />
          <CellLegend line="sql" />
        </div>
        <StatStrip
          label="דוגמה לפס מספרים"
          items={[
            { icon: <BookOpen />, value: 42, label: 'שיעורים' },
            { icon: <Target />, value: 118, label: 'תרגילים' },
            { icon: <Zap />, value: 6, label: 'ימים ברצף' },
            { icon: <Star />, value: '1,240', label: 'נקודות' },
          ]}
        />
      </div>
    </Block>
  );
}
