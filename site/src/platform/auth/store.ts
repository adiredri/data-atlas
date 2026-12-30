import { useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { loginRequest, recoverRequest, signupRequest, type AuthResult } from '../api';
import { supabase } from '../client';
import { storedUserId, WEAK_SIGNAL_MS } from './offline';
import { setRemember } from './remember';
import { flushNow, startProgressSync } from '../progress/controller';
import { queue, setProgressOwner, notifyProgress } from '../progress/store';
import type { Profile } from '../types';

export interface AuthState {
  status: 'loading' | 'anon' | 'authed';
  userId: string | null;
  profile: Profile | null;
}

let state: AuthState = { status: 'loading', userId: null, profile: null };
const listeners = new Set<() => void>();
function set(next: AuthState) {
  state = next;
  listeners.forEach((l) => l());
}

export const getAuth = () => state;
export function useAuth(): AuthState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

async function loadProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select('id, username, display_name, avatar, avatar_path').eq('id', userId).maybeSingle();
  return (data as Profile | null) ?? null;
}

/** Opens the site for the person whose session is stored here, when the server cannot be asked (auth/offline.ts). */
function applyStored(): boolean {
  const userId = storedUserId();
  if (!userId) return false;
  setProgressOwner(userId);
  if (state.userId !== userId || state.status !== 'authed') set({ status: 'authed', userId, profile: state.userId === userId ? state.profile : null });
  return true;
}

async function apply(session: Session | null) {
  if (!session) {
    // a real sign-out removes the stored session first, so it is not caught here
    if (!navigator.onLine && applyStored()) return;
    setProgressOwner(null);
    set({ status: 'anon', userId: null, profile: null });
    return;
  }
  const userId = session.user.id;
  setProgressOwner(userId);
  // progress made before signing in belongs to this person from now on
  if (queue.adopt(userId)) notifyProgress();
  set({ status: 'authed', userId, profile: state.userId === userId ? state.profile : null });
  const profile = await loadProfile(userId);
  if (getAuth().userId === userId) set({ status: 'authed', userId, profile });
}

let started = false;
/** Called once from main.tsx. Restores the stored session and starts the progress sync. */
export function initAuth(): void {
  if (started) return;
  started = true;
  startProgressSync(() => state.userId);
  supabase.auth.onAuthStateChange((_event, session) => {
    // never await supabase calls inside this callback (deadlock risk): hand over to a microtask
    queueMicrotask(() => void apply(session));
  });
  if (!navigator.onLine) applyStored();
  const weak = setTimeout(() => state.status === 'loading' && applyStored(), WEAK_SIGNAL_MS);
  void supabase.auth.getSession().then(({ data, error }) => {
    clearTimeout(weak);
    // the server could not be reached (not a refusal): keep the stored sign-in
    if (!data.session && error?.name === 'AuthRetryableFetchError' && applyStored()) return;
    return apply(data.session);
  });
}

async function adoptSession(res: AuthResult): Promise<boolean> {
  if (!res.session) return false;
  const { error } = await supabase.auth.setSession({ access_token: res.session.access_token, refresh_token: res.session.refresh_token });
  if (error) return false;
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (userId) void flushNow(userId);
  return true;
}

export async function login(username: string, password: string, remember = true): Promise<void> {
  setRemember(remember);
  const res = await loginRequest({ username, password });
  await adoptSession(res);
}

/**
 * The server ends every session of a member whose password changed, this tab's too. Signing in again with the new password
 * keeps this device in. Returns false when that did not work, and the person has to sign in by hand.
 */
export async function renewSession(username: string, password: string): Promise<boolean> {
  try {
    return await adoptSession(await loginRequest({ username, password }));
  } catch {
    return false;
  }
}

/** Returns the recovery code, which the person must be shown exactly once. */
export async function signup(input: { username: string; password: string; invite_code?: string; display_name?: string }, remember = true): Promise<string> {
  setRemember(remember);
  const res = await signupRequest(input);
  await adoptSession(res);
  return res.recovery_code;
}

/** Resets the password with a recovery code; returns the NEW recovery code. */
export async function recover(username: string, recoveryCode: string, newPassword: string): Promise<string> {
  const res = await recoverRequest({ username, recovery_code: recoveryCode, new_password: newPassword });
  return res.recovery_code;
}

/** Reloads the signed-in member's profile row after the profile page changed it. */
export async function refreshProfile(): Promise<void> {
  const userId = state.userId;
  if (!userId) return;
  const profile = await loadProfile(userId);
  if (getAuth().userId === userId) set({ status: 'authed', userId, profile });
}

export async function logout(): Promise<void> {
  await supabase.auth.signOut();
}
