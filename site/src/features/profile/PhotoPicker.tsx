import { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Button, cn, useToast } from '@/ui';
import { AVATAR_PRESETS, removePhoto, shrinkPhoto, uploadPhoto } from '@/platform/profile';
import { refreshProfile } from '@/platform/auth/store';
import { ProfileAvatar } from './ProfileAvatar';

/** Photo upload plus the 24 preset glyphs. Photo changes save at once; the preset is saved with the profile form. */
export function PhotoPicker({ userId, preset, path, onPreset }: { userId: string; preset: string; path: string | null | undefined; onPreset: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const blob = await shrinkPhoto(file);
      await uploadPhoto(userId, blob, path);
      await refreshProfile();
      toast.show({ title: 'התמונה עודכנה' });
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      toast.show({ title: code === 'type' ? 'אפשר להעלות רק PNG, JPEG או WebP.' : 'העלאת התמונה נכשלה. נסה תמונה אחרת.' });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function clear() {
    if (!path) return;
    setBusy(true);
    try {
      await removePhoto(userId, path);
      await refreshProfile();
      toast.show({ title: 'התמונה הוסרה' });
    } catch {
      toast.show({ title: 'ההסרה נכשלה. נסה שוב.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <ProfileAvatar preset={preset} path={path} size="lg" />
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-label="בחירת תמונה" onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" variant="secondary" loading={busy} icon={<Camera className="size-4" />} onClick={() => input.current?.click()}>
            {path ? 'החלפת תמונה' : 'העלאת תמונה'}
          </Button>
          {path && (
            <Button type="button" variant="quiet" disabled={busy} icon={<Trash2 className="size-4" />} onClick={() => void clear()}>
              הסרה
            </Button>
          )}
        </div>
      </div>
      <p className="m-0 text-xs text-t2">התמונה מוקטנת בדפדפן ל-256 פיקסלים לפני ההעלאה. בלי תמונה מוצג הסמל שבחרת כאן.</p>
      <div role="radiogroup" aria-label="סמל במקום תמונה" className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-12">
        {AVATAR_PRESETS.map((id, i) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={preset === id}
            aria-label={`סמל ${i + 1}`}
            onClick={() => onPreset(id)}
            className={cn('grid aspect-square place-items-center rounded-full border-0 bg-transparent p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pri', preset === id ? 'ring-2 ring-pri' : 'opacity-80 hover:opacity-100')}
          >
            <ProfileAvatar preset={id} size="md" className="size-full" />
          </button>
        ))}
      </div>
    </div>
  );
}
