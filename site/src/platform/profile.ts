// Pure helpers and Supabase calls for the personal profile (backend migration 8, see backend/SCHEMA.md "Personal profile").
import { SUPABASE_URL } from './config';
import { supabase } from './client';
import { callFunction } from './api';
import type { ProfileDetails } from './types';

export const AVATAR_PRESETS = Array.from({ length: 24 }, (_, i) => `a${String(i + 1).padStart(2, '0')}`);
export const PHOTO_MAX_BYTES = 512 * 1024;
const PHOTO_SIDE = 256;

/** Public URL of an uploaded photo. Built by hand: `getPublicUrl` is synchronous and the lazy client answers only promises. */
export function avatarUrl(path: string | null | undefined): string | null {
  return path ? `${SUPABASE_URL}/storage/v1/object/public/avatars/${path}` : null;
}

export function ageFromBirthYear(year: number | null | undefined, now = new Date()): number | null {
  if (!year) return null;
  const age = now.getFullYear() - year;
  return age >= 0 && age <= 110 ? age : null;
}

/** Local calendar date as `YYYY-MM-DD`, the value format of an `<input type="date">`. */
export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Parses the date picker value; empty is fine, a date before 1920 or in the future is refused. */
export function parseBirthDate(raw: string, now = new Date()): { value: string | null; year: number | null; error: string | null } {
  const t = raw.trim();
  if (!t) return { value: null, year: null, error: null };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  const real = !!d && !!m && d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
  if (!real || !d || d.getFullYear() < 1920 || t > isoDate(now)) return { value: null, year: null, error: 'תאריך לידה בין 1920 להיום.' };
  return { value: t, year: d.getFullYear(), error: null };
}

/** Whole years since the birth date (the birthday counts on the day itself). */
export function ageFromBirthDate(date: string | null | undefined, now = new Date()): number | null {
  const parsed = date ? parseBirthDate(date, now) : null;
  if (!parsed?.value) return null;
  const [y, m, d] = parsed.value.split('-').map(Number) as [number, number, number];
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 0 && age <= 110 ? age : null;
}

/** The server accepts only https URLs; returns an error message or null. Empty is fine. */
export function linkError(raw: string, host: 'linkedin.com' | 'github.com'): string | null {
  const t = raw.trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    if (u.protocol !== 'https:') return 'הקישור חייב להתחיל ב-https://';
    if (u.hostname !== host && !u.hostname.endsWith(`.${host}`)) return `הקישור צריך להיות לכתובת ב-${host}.`;
    return null;
  } catch {
    return 'זו לא כתובת תקינה.';
  }
}

export const clampInt = (raw: string, min: number, max: number) => Math.min(Math.max(parseInt(raw, 10) || 0, min), max);

export const CROP_MAX_ZOOM = 4;

export interface CropView {
  /** natural size of the picked image */
  w: number;
  h: number;
  /** side of the square preview in screen pixels */
  view: number;
  /** 1 fills the square (cover), up to CROP_MAX_ZOOM */
  zoom: number;
  /** how far the image centre sits from the square centre, in screen pixels (positive = right / down) */
  ox: number;
  oy: number;
}

/** Keeps the photo covering the whole circle: clamps the zoom and the pan, and returns the source square to cut out of the image. */
export function cropSource({ w, h, view, zoom, ox, oy }: CropView): { zoom: number; ox: number; oy: number; sx: number; sy: number; side: number } {
  const z = Math.min(Math.max(zoom, 1), CROP_MAX_ZOOM);
  const scale = (view / Math.min(w, h)) * z;
  const maxX = Math.max(0, (w * scale - view) / 2);
  const maxY = Math.max(0, (h * scale - view) / 2);
  const cx = Math.min(Math.max(ox, -maxX), maxX);
  const cy = Math.min(Math.max(oy, -maxY), maxY);
  return { zoom: z, ox: cx, oy: cy, sx: (w * scale - view) / 2 / scale - cx / scale, sy: (h * scale - view) / 2 / scale - cy / scale, side: view / scale };
}

/** Cuts the chosen square out of a picked image and shrinks it to a 256x256 WebP so it stays far below the 512 KB bucket limit. Without a crop: the centre square. */
export async function shrinkPhoto(file: File | Blob, crop?: Omit<CropView, 'w' | 'h'>): Promise<Blob> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('type');
  const bmp = await createImageBitmap(file);
  const c = cropSource({ w: bmp.width, h: bmp.height, view: 1, zoom: 1, ox: 0, oy: 0, ...crop });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_SIDE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, c.sx, c.sy, c.side, c.side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
  bmp.close?.();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.85));
  if (!blob || blob.size > PHOTO_MAX_BYTES) throw new Error('size');
  return blob;
}

/** Uploads a new photo under the member's own folder, points the profile at it, then removes the previous file. */
export async function uploadPhoto(userId: string, blob: Blob, previousPath: string | null | undefined): Promise<string> {
  const path = `${userId}/${Date.now()}.webp`;
  const up = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/webp', upsert: false });
  if (up.error) throw up.error;
  const upd = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId);
  if (upd.error) throw upd.error;
  if (previousPath) await supabase.storage.from('avatars').remove([previousPath]);
  return path;
}

export async function removePhoto(userId: string, previousPath: string): Promise<void> {
  const upd = await supabase.from('profiles').update({ avatar_path: null }).eq('id', userId);
  if (upd.error) throw upd.error;
  await supabase.storage.from('avatars').remove([previousPath]);
}

export interface PrivateRow {
  birth_year: number | null;
  /** `YYYY-MM-DD` from the date picker; `birth_year` is kept in step with it */
  birth_date: string | null;
  city: string | null;
  /** ISO 3166-1 alpha-2 code, e.g. "IL" */
  country: string | null;
}

export async function loadPrivate(userId: string): Promise<PrivateRow> {
  const { data } = await supabase.from('profile_private').select('birth_year, birth_date, city, country').eq('user_id', userId).maybeSingle();
  return (data as PrivateRow | null) ?? { birth_year: null, birth_date: null, city: null, country: null };
}

export const savePrivate = (userId: string, row: PrivateRow) => supabase.from('profile_private').upsert({ user_id: userId, ...row });

export const changePassword = async (token: string, current_password: string, new_password: string) =>
  callFunction<{ ok: true }>('change-password', { current_password, new_password }, { token });

export type DetailsDraft = Pick<
  ProfileDetails,
  'bio' | 'role_current' | 'role_target' | 'weekly_goal_minutes' | 'weekly_goal_lessons' | 'privacy' | 'first_name' | 'last_name' | 'years_experience' | 'company' | 'links'
>;

const targetCache = new Map<string, string | null>();
/** The member's target role ("בדרך ל-Data Engineer"), read once per session; null when none is set or the read fails. */
export async function loadRoleTarget(userId: string): Promise<string | null> {
  if (targetCache.has(userId)) return targetCache.get(userId) ?? null;
  const { data } = await supabase.from('profile_details').select('role_target').eq('user_id', userId).maybeSingle();
  const v = (data as { role_target: string | null } | null)?.role_target?.trim() || null;
  targetCache.set(userId, v);
  return v;
}
