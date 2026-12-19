import { useState } from 'react';
import { Camera } from 'lucide-react';
import { cn } from '@/ui';
import { AVATAR_PRESETS } from '@/platform/profile';
import { AvatarSheet } from './AvatarCropper';
import { ProfileAvatar } from './ProfileAvatar';

export const PRESET_GROUP_ID = 'profile-presets';

/** The photo with a small round edit button on its corner (a camera, "+" feel) that opens the upload-and-crop sheet. Photo changes save at once. */
export function EditablePhoto({ userId, preset, path }: { userId: string; preset: string; path: string | null | undefined }) {
  const [sheet, setSheet] = useState(false);
  return (
    <div className="relative shrink-0">
      <ProfileAvatar preset={preset} path={path} size="xl" />
      <button
        type="button"
        onClick={() => setSheet(true)}
        aria-label={path ? 'החלפת תמונה' : 'העלאת תמונה'}
        title={path ? 'החלפת תמונה' : 'העלאת תמונה'}
        className="motion-state hit-area absolute -bottom-0.5 inset-e-0 grid size-8 place-items-center rounded-full border-2 border-s1 bg-pri p-0 text-on-pri shadow-1 transition-transform hover:scale-105"
      >
        <Camera className="size-4" aria-hidden="true" />
      </button>
      <AvatarSheet open={sheet} onOpenChange={setSheet} userId={userId} path={path} onPickPreset={() => document.querySelector<HTMLElement>(`#${PRESET_GROUP_ID} [role=radio]`)?.focus()} />
    </div>
  );
}

/** The 24 preset glyphs shown when there is no photo. The choice is saved with the profile form. */
export function PresetPicker({ preset, onPreset }: { preset: string; onPreset: (id: string) => void }) {
  return (
    <div id={PRESET_GROUP_ID} role="radiogroup" aria-label="סמל במקום תמונה" className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-12">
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
  );
}
