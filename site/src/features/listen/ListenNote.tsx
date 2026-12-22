import { canPronounce, pickVoice, useVoices } from '@/features/library/pronounce';
import { usePhone } from '@/ui';

/** For the settings page: says why there is no listen button on a phone without a Hebrew voice. */
export function ListenNote() {
  const phone = usePhone();
  const voices = useVoices();
  if (!phone || (canPronounce() && pickVoice(voices, 'he'))) return null;
  return (
    <p className="m-0 text-sm text-t2">
      בטלפון הזה אין קול בעברית, ולכן אין כפתור להאזנה לשיעור. אפשר להוסיף קול בעברית בהגדרות הטלפון, בתפריט הנגישות או ההקראה.
    </p>
  );
}
