import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2 } from 'lucide-react';
import { Button } from '@/ui';
import { InfoTip } from '@/ui/InfoTip';

const supported = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';

/**
 * Answer out loud (round 4, W3): record with the microphone, listen back, delete. The recording stays in this tab, it is
 * never uploaded or saved, so closing the page deletes it. Without a microphone or `MediaRecorder` the control is not shown.
 */
export function AnswerRecorder() {
  const [state, setState] = useState<'idle' | 'rec' | 'ready' | 'denied'>('idle');
  const [url, setUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const last = useRef<string | null>(null);

  const release = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(
    () => () => {
      if (recorder.current?.state === 'recording') recorder.current.stop();
      release();
      if (last.current) URL.revokeObjectURL(last.current);
    },
    [],
  );
  if (!supported()) return null;

  const start = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      chunks.current = [];
      const r = new MediaRecorder(s);
      recorder.current = r;
      r.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data);
      r.onstop = () => {
        if (last.current) URL.revokeObjectURL(last.current);
        const next = URL.createObjectURL(new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }));
        last.current = next;
        setUrl(next);
        setState('ready');
        release();
      };
      r.start();
      setState('rec');
    } catch {
      release();
      setState('denied');
    }
  };
  const stop = () => recorder.current?.stop();
  const drop = () => {
    if (last.current) URL.revokeObjectURL(last.current);
    last.current = null;
    setUrl(null);
    setState('idle');
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {state !== 'rec' && state !== 'ready' && (
        <Button variant="secondary" size="sm" onClick={() => void start()} icon={<Mic className="size-4" aria-hidden="true" />}>
          ענו בקול
        </Button>
      )}
      {state === 'rec' && (
        <Button size="sm" onClick={stop} icon={<Square className="size-4" aria-hidden="true" />}>
          עצור הקלטה
        </Button>
      )}
      {state === 'rec' && (
        <span role="status" className="text-sm font-semibold text-bad-ink">
          מקליט…
        </span>
      )}
      {state === 'ready' && url && (
        <>
          <audio controls src={url} aria-label="ההקלטה שלי" className="h-9 max-w-full" />
          <Button variant="quiet" size="sm" onClick={drop} icon={<Trash2 className="size-4" aria-hidden="true" />}>
            מחק
          </Button>
        </>
      )}
      {state === 'denied' && (
        <span role="status" className="text-sm text-t2">
          אין גישה למיקרופון. אפשר לענות בכתיבה.
        </span>
      )}
      <InfoTip label="על ההקלטה">ההקלטה נשארת בדפדפן בלבד ואינה נשמרת או נשלחת. כשסוגרים את העמוד היא נמחקת. אחרי שעניתם, פתחו את התשובה לדוגמה ובדקו מול המחוון.</InfoTip>
    </div>
  );
}
