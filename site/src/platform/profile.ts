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

export function parseBirthYear(raw: string, now = new Date()): { value: number | null; error: string | null } {
  const t = raw.trim();
  if (!t) return { value: null, error: null };
  const n = Number(t);
  if (!Number.isInteger(n) || n < 1920 || n > now.getFullYear()) return { value: null, error: `שנת לידה בין 1920 ל-${now.getFullYear()}.` };
  return { value: n, error: null };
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

/** Shrinks a picked image to a 256x256 WebP square (centre crop) so it stays far below the 512 KB bucket limit. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('type');
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_SIDE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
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
  city: string | null;
}

export async function loadPrivate(userId: string): Promise<PrivateRow> {
  const { data } = await supabase.from('profile_private').select('birth_year, city').eq('user_id', userId).maybeSingle();
  return (data as PrivateRow | null) ?? { birth_year: null, city: null };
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
