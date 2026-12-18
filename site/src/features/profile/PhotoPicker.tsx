import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { Button, cn } from '@/ui';
import { AVATAR_PRESETS } from '@/platform/profile';
import { AvatarSheet } from './AvatarCropper';
import { ProfileAvatar } from './ProfileAvatar';

/** The photo, a button that opens the upload-and-crop sheet, and the 24 preset glyphs. Photo changes save at once; the preset is saved with the profile form. */
export function PhotoPicker({ userId, preset, path, onPreset }: { userId: string; preset: string; path: string | null | undefined; onPreset: (id: string) => void }) {
  const [sheet, setSheet] = useState(false);
  const presets = useRef<HTMLDivElement>(null);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <ProfileAvatar preset={preset} path={path} size="lg" />
        <Button type="button" variant="secondary" icon={<Camera className="size-4" />} onClick={() => setSheet(true)}>
          {path ? 'החלפת תמונה' : 'העלאת תמונה'}
        </Button>
      </div>
      <AvatarSheet open={sheet} onOpenChange={setSheet} userId={userId} path={path} onPickPreset={() => presets.current?.querySelector<HTMLElement>('[role=radio]')?.focus()} />
      <p className="m-0 text-xs text-t2">בלי תמונה מוצג הסמל שבחרת כאן. התמונה נחתכת ומוקטנת בדפדפן לפני ההעלאה.</p>
      <div ref={presets} role="radiogroup" aria-label="סמל במקום תמונה" className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-12">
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
