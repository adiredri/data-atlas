import { useState } from 'react';
import { useAnimatedNavigate } from '@/app/transition';
import { Check, Copy } from 'lucide-react';
import { Button, Callout, Ltr, useToast } from '@/ui';
import { AuthCard } from './fields';

/** Shown once after signup: the recovery code replaces "forgot password by email", so it must be saved now. */
export function RecoveryCodeScreen({ code, title = 'הקוד לשחזור הסיסמה', onContinue }: { code: string; title?: string; onContinue?: () => void }) {
  const navigate = useAnimatedNavigate();
  const toast = useToast();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.show({ title: 'הקוד הועתק' });
    } catch {
      toast.show({ title: 'לא הצלחנו להעתיק', description: 'סמן את הקוד והעתק ידנית.' });
    }
  }

  return (
    <AuthCard title={title} lead="אין אימייל באתר, אז זה הדרך היחידה לאפס סיסמה בעצמך.">
      <div className="grid gap-3">
        <output
          aria-label="קוד שחזור"
          className="block select-all rounded-lg border border-bd bg-s2 p-4 text-center text-xl font-bold tracking-wider text-t1"
        >
          <Ltr mono>{code}</Ltr>
        </output>
        <Button variant="secondary" icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />} onClick={copy}>
          {copied ? 'הועתק' : 'העתקת הקוד'}
        </Button>
        <Callout kind="trap" title="הקוד מוצג פעם אחת בלבד">
          שמור אותו במנהל סיסמאות או בהערה פרטית. מי שיש לו את הקוד יכול לאפס את הסיסמה שלך.
        </Callout>
        <label className="flex items-start gap-2.5 text-sm text-t1">
          <input type="checkbox" className="mt-1 size-5 accent-(--pri)" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          שמרתי את הקוד במקום בטוח
        </label>
        <Button disabled={!saved} onClick={() => (onContinue ? onContinue() : navigate('/'))}>
          המשך לאתר
        </Button>
      </div>
    </AuthCard>
  );
}

