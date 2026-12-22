import TaskBrief from '@/features/ai-lab/TaskBrief';
import TokenBudget from '@/features/ai-lab/TokenBudget';
import { Block, Label } from './Block';

export function AiLabDemo() {
  return (
    <Block
      id="ai-lab"
      n={25}
      title="תרגול עבודה עם AI"
      names="TokenBudget · TaskBrief"
      spec={[
        ['איפה', 'בסעיף "שחק עם זה" של מודול m82. אין קריאה למודל ואין רשת: חישוב ובדיקת כללים במכשיר.'],
        ['מחירים', 'קובץ אחד עם תאריך אימות, `features/ai-lab/prices.json`.'],
        ['נגישות', 'כל שדה מתויג, התוצאה מוכרזת לקורא מסך, ומצב של שדה נאמר בסימן ובמילים.'],
      ]}
    >
      <Label>מחשבון טוקנים</Label>
      <TokenBudget />
      <Label>בונה תדריך</Label>
      <TaskBrief />
    </Block>
  );
}
