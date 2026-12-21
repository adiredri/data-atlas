import { useState } from 'react';
import { Block } from './Block';
import { MultiSelect, type MultiOption } from '@/ui/MultiSelect';

const OPTIONS: MultiOption[] = [
  { value: 'devops', label: 'DevOps', count: 208 },
  { value: 'cloud', label: 'ענן', count: 94 },
  { value: 'storage', label: 'אחסון', count: 76 },
  { value: 'streaming', label: 'סטרימינג', count: 61 },
  { value: 'governance', label: 'ממשל נתונים', count: 44 },
  { value: 'insurance', label: 'ביטוח', count: 133 },
];

/** The multi-select "chosen" box, live: chips in the box, a search field and a listbox with counts, and the inline form of a sheet. */
export function MultiSelectDemo() {
  const [value, setValue] = useState<string[]>(['devops', 'cloud']);
  return (
    <Block
      id="multiselect"
      n={23}
      title="בחירה מרובה (תיבת chosen)"
      names="MultiSelect"
      spec={[
        ['מראה', 'התיבה מציגה את הבחירות כתגיות עם x (עד שתיים, ואחריהן +N). לחיצה פותחת חלונית עם שדה חיפוש ורשימה עם ספירות.'],
        ['מקלדת', 'בשדה החיפוש: חיצים לזוז בין האפשרויות, Enter לסימון, Backspace בשדה ריק מסיר את האחרונה, Esc סוגר. הרשימה היא listbox עם aria-multiselectable.'],
        ['בטלפון', 'בגיליון סינון משתמשים בצורה inline: אותה רשימה, בלי חלונית צפה, והתגיות מעליה.'],
      ]}
    >
      <div className="grid min-w-0 max-w-md grid-cols-[minmax(0,1fr)] gap-4">
        <MultiSelect label="תחום" placeholder="כל התחומים" searchLabel="חיפוש תחום" options={OPTIONS} value={value} onChange={setValue} />
        <MultiSelect inline label="תחום (inline)" placeholder="כל התחומים" searchLabel="חיפוש תחום" options={OPTIONS} value={value} onChange={setValue} />
      </div>
    </Block>
  );
}
