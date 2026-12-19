import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Camera, ImageUp, Minus, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button, Modal, cn, useDevice, useToast } from '@/ui';
import { CROP_MAX_ZOOM, cropSource, removePhoto, shrinkPhoto, uploadPhoto } from '@/platform/profile';
import { refreshProfile } from '@/platform/auth/store';

/** Side of the square preview in CSS pixels. The circle inside it is the part that stays; the same numbers drive the saved 256px copy. */
const VIEW = 280;

interface Picked {
  file: File;
  url: string;
  w: number;
  h: number;
}

const SOURCE = 'flex min-h-touch w-full items-center gap-3 rounded-lg border-0 bg-fill px-3.5 text-start text-base font-semibold text-t1 motion-state transition-colors hover:bg-fill-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pri';

/**
 * Changing the photo (Y4): a dialog on desktop and a bottom sheet on phone. Step one asks where the picture comes from, step two lets
 * the member move and zoom the picture under a circle before it is saved. The saved file is still the 256px WebP the bucket expects.
 */
export function AvatarSheet({ open, onOpenChange, userId, path, onPickPreset }: { open: boolean; onOpenChange: (o: boolean) => void; userId: string; path: string | null | undefined; onPickPreset: () => void }) {
  const device = useDevice();
  const toast = useToast();
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  const reset = useCallback(() => {
    setPicked((p) => {
      if (p) URL.revokeObjectURL(p.url);
      return null;
    });
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const change = (o: boolean) => {
    if (!o) reset();
    onOpenChange(o);
  };

  function choose(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return void toast.show({ title: 'אפשר להעלות רק PNG, JPEG או WebP.' });
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      reset();
      setPicked({ file, url, w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.show({ title: 'לא הצלחתי לקרוא את התמונה. נסה תמונה אחרת.' });
    };
    img.src = url;
  }

  async function save() {
    if (!picked) return;
    setBusy(true);
    try {
      const c = cropSource({ w: picked.w, h: picked.h, view: VIEW, zoom, ox: pan.x, oy: pan.y });
      const blob = await shrinkPhoto(picked.file, { view: VIEW, zoom: c.zoom, ox: c.ox, oy: c.oy });
      await uploadPhoto(userId, blob, path);
      await refreshProfile();
      toast.show({ title: 'התמונה עודכנה' });
      change(false);
    } catch {
      toast.show({ title: 'העלאת התמונה נכשלה. נסה תמונה אחרת.' });
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (!path) return;
    setBusy(true);
    try {
      await removePhoto(userId, path);
      await refreshProfile();
      toast.show({ title: 'התמונה הוסרה' });
      change(false);
    } catch {
      toast.show({ title: 'ההסרה נכשלה. נסה שוב.' });
    } finally {
      setBusy(false);
    }
  }

  const inputs = (
    <>
      <input ref={gallery} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-label="בחירת תמונה מהמכשיר" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={camera} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} aria-label="צילום תמונה" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
    </>
  );

  return (
    <Modal open={open} onOpenChange={change} title={picked ? 'התאמת התמונה' : 'תמונת פרופיל'} description={picked ? 'גרור כדי להזיז, והגדל או הקטן כדי לבחור מה ייכנס לעיגול.' : 'מאיפה לקחת את התמונה?'} fit>
      {inputs}
      {!picked ? (
        <div className="grid gap-2.5 pb-1">
          <button type="button" className={SOURCE} onClick={() => gallery.current?.click()}>
            <ImageUp className="size-5 text-pri" aria-hidden="true" />
            {device === 'phone' ? 'מהגלריה או מהקבצים' : 'העלאה מהמחשב'}
          </button>
          {device === 'phone' && (
            <button type="button" className={SOURCE} onClick={() => camera.current?.click()}>
              <Camera className="size-5 text-pri" aria-hidden="true" />
              צילום תמונה עכשיו
            </button>
          )}
          <button
            type="button"
            className={SOURCE}
            onClick={() => {
              change(false);
              onPickPreset();
            }}
          >
            <Sparkles className="size-5 text-pri" aria-hidden="true" />
            בחירת סמל מוכן
          </button>
          {path && (
            <button type="button" className={cn(SOURCE, 'text-bad-ink')} disabled={busy} onClick={() => void clear()}>
              <Trash2 className="size-5" aria-hidden="true" />
              הסרת התמונה הנוכחית
            </button>
          )}
        </div>
      ) : (
        <div className="grid justify-items-center gap-4 pb-1">
          <Cropper picked={picked} zoom={zoom} pan={pan} onZoom={setZoom} onPan={setPan} />
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="quiet" disabled={busy} onClick={() => (device === 'phone' ? reset() : gallery.current?.click())}>
              בחירת תמונה אחרת
            </Button>
            <Button type="button" loading={busy} onClick={() => void save()}>
              שמירת התמונה
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** The square with the picture under a circular window: drag to move, wheel / pinch / slider to zoom, arrow keys and + - from the keyboard. */
function Cropper({ picked, zoom, pan, onZoom, onPan }: { picked: Picked; zoom: number; pan: { x: number; y: number }; onZoom: (z: number) => void; onPan: (p: { x: number; y: number }) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const state = useRef({ zoom, pan });
  useEffect(() => {
    state.current = { zoom, pan };
  });

  const c = cropSource({ w: picked.w, h: picked.h, view: VIEW, zoom, ox: pan.x, oy: pan.y });
  const scale = (VIEW / Math.min(picked.w, picked.h)) * c.zoom;

  /** Applies a new zoom and/or pan and keeps the picture covering the circle. */
  const apply = useCallback(
    (next: { zoom?: number; x?: number; y?: number }) => {
      const s = state.current;
      const r = cropSource({ w: picked.w, h: picked.h, view: VIEW, zoom: next.zoom ?? s.zoom, ox: next.x ?? s.pan.x, oy: next.y ?? s.pan.y });
      onZoom(r.zoom);
      onPan({ x: r.ox, y: r.oy });
    },
    [picked.w, picked.h, onZoom, onPan],
  );

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      apply({ zoom: state.current.zoom * Math.exp(-e.deltaY * 0.0015) });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [apply]);

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: state.current.zoom };
    }
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      apply({ zoom: pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist) });
    } else {
      apply({ x: state.current.pan.x + (e.clientX - prev.x), y: state.current.pan.y + (e.clientY - prev.y) });
    }
  };
  const up = (e: RPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = 12;
    const s = state.current;
    const map: Record<string, () => void> = {
      ArrowLeft: () => apply({ x: s.pan.x + step }),
      ArrowRight: () => apply({ x: s.pan.x - step }),
      ArrowUp: () => apply({ y: s.pan.y + step }),
      ArrowDown: () => apply({ y: s.pan.y - step }),
      '+': () => apply({ zoom: s.zoom + 0.2 }),
      '=': () => apply({ zoom: s.zoom + 0.2 }),
      '-': () => apply({ zoom: s.zoom - 0.2 }),
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  };

  return (
    <div className="grid justify-items-center gap-4">
      <div
        ref={box}
        role="group"
        tabIndex={0}
        aria-label="אזור חיתוך התמונה. גרור כדי להזיז, גלגלת או מחוון כדי להגדיל. מקשי החצים מזיזים, פלוס ומינוס משנים את הגודל."
        data-testid="avatar-crop"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        style={{ width: VIEW, height: VIEW, touchAction: 'none' }}
        className="relative cursor-grab select-none overflow-hidden rounded-lg bg-s2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pri active:cursor-grabbing"
      >
        <img
          src={picked.url}
          alt=""
          draggable={false}
          style={{ position: 'absolute', maxWidth: 'none', width: picked.w * scale, height: picked.h * scale, left: VIEW / 2 - (picked.w * scale) / 2 + c.ox, top: VIEW / 2 - (picked.h * scale) / 2 + c.oy }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_200px_var(--scrim)] ring-2 ring-s1" />
      </div>
      <div className="flex w-full max-w-xs items-center gap-3" dir="ltr">
        <button type="button" aria-label="הקטנה" onClick={() => apply({ zoom: state.current.zoom - 0.25 })} className="grid size-touch place-items-center rounded-full border-0 bg-fill text-t1 hover:bg-fill-2 lg:size-ctl">
          <Minus className="size-4" aria-hidden="true" />
        </button>
        <input type="range" aria-label="זום" min={1} max={CROP_MAX_ZOOM} step={0.01} value={c.zoom} onChange={(e) => apply({ zoom: Number(e.target.value) })} className="h-6 min-w-0 flex-1 accent-(--pri)" />
        <button type="button" aria-label="הגדלה" onClick={() => apply({ zoom: state.current.zoom + 0.25 })} className="grid size-touch place-items-center rounded-full border-0 bg-fill text-t1 hover:bg-fill-2 lg:size-ctl">
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
