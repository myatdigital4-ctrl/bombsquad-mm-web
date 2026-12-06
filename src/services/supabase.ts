import { createClient, User } from '@supabase/supabase-js';
import type { GameMode } from '../game/constants';

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  'https://plvekmiufscglxgomrga.supabase.co';
const SUPABASE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  'sb_publishable_AGbd3PqDdI7iTImhmnL-VA_7d0AIfZS';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 20,
    },
  },
});

export interface PlayerProfile {
  id: string;
  email: string | null;
  display_name: string | null;
}

export interface BombSquadProgress {
  tickets: number;
  unlocked_chars: string[];
  total_kills: number;
  total_wins: number;
}

export interface LeaderboardEntry {
  id: string;
  user_id: string;
  display_name: string;
  mode: GameMode;
  preset: string;
  score: number;
  wave: number;
  kills: number;
  updated_at: string;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  error: string | null;
}

const DEFAULT_UNLOCKED = ['spaz', 'kronk', 'zoe', 'mel', 'ninja', 'pirate', 'bear', 'frosty'];
const LOCAL_PROGRESS_KEY = 'bombsquad_mm_progress_v4';

export function loadLocalProgress(): BombSquadProgress {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BombSquadProgress>;
      return {
        tickets: typeof parsed.tickets === 'number' ? Math.max(0, parsed.tickets) : 150,
        unlocked_chars: Array.isArray(parsed.unlocked_chars)
          ? Array.from(new Set([...DEFAULT_UNLOCKED, ...parsed.unlocked_chars]))
          : [...DEFAULT_UNLOCKED],
        total_kills: typeof parsed.total_kills === 'number' ? parsed.total_kills : 0,
        total_wins: typeof parsed.total_wins === 'number' ? parsed.total_wins : 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    tickets: 150,
    unlocked_chars: [...DEFAULT_UNLOCKED],
    total_kills: 0,
    total_wins: 0,
  };
}

export function saveLocalProgress(progress: BombSquadProgress): void {
  try {
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function getOwnProfile(userId: string): Promise<PlayerProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, display_name')
    .eq('id', userId)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function loadBombSquadProgress(user: User | null): Promise<BombSquadProgress> {
  const local = loadLocalProgress();
  if (!user) return local;

  const { data, error } = await supabase
    .from('bombsquad_profiles')
    .select('tickets, unlocked_chars, total_kills, total_wins')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !data) {
    // Create initial row for this authenticated user
    await supabase.from('bombsquad_profiles').upsert(
      {
        user_id: user.id,
        tickets: local.tickets,
        unlocked_chars: local.unlocked_chars,
        total_kills: local.total_kills,
        total_wins: local.total_wins,
      },
      { onConflict: 'user_id' },
    );
    return local;
  }

  const merged: BombSquadProgress = {
    tickets: Math.max(data.tickets ?? 150, local.tickets),
    unlocked_chars: Array.from(
      new Set([...DEFAULT_UNLOCKED, ...(data.unlocked_chars ?? []), ...local.unlocked_chars]),
    ),
    total_kills: Math.max(data.total_kills ?? 0, local.total_kills),
    total_wins: Math.max(data.total_wins ?? 0, local.total_wins),
  };
  saveLocalProgress(merged);
  return merged;
}

export async function saveBombSquadProgress(
  user: User | null,
  progress: BombSquadProgress,
): Promise<void> {
  saveLocalProgress(progress);
  if (!user) return;
  await supabase.from('bombsquad_profiles').upsert(
    {
      user_id: user.id,
      tickets: progress.tickets,
      unlocked_chars: progress.unlocked_chars,
      total_kills: progress.total_kills,
      total_wins: progress.total_wins,
    },
    { onConflict: 'user_id' },
  );
}

export async function updateDisplayName(userId: string, displayName: string): Promise<string | null> {
  const clean = displayName.trim().slice(0, 32);
  if (!clean) return 'Display name cannot be empty';
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: clean })
    .eq('id', userId);
  return error ? error.message : null;
}

export async function signInWithEmail(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? error.message : null;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<string | null> {
  const clean = displayName.trim().slice(0, 32) || email.split('@')[0];
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: clean,
      },
    },
  });
  return error ? error.message : null;
}

export async function signOutUser(): Promise<void> {
  await supabase.auth.signOut();
}

export async function submitBombSquadScore(params: {
  user: User;
  displayName: string;
  mode: GameMode;
  preset: string;
  score: number;
  wave: number;
  kills: number;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanName = params.displayName.trim().slice(0, 32) || 'BombSquad Player';
  const score = Math.max(0, Math.floor(params.score));

  const { data: existing } = await supabase
    .from('bombsquad_scores')
    .select('score, wave, kills')
    .eq('user_id', params.user.id)
    .eq('mode', params.mode)
    .maybeSingle();

  const bestScore = Math.max(score, existing?.score ?? 0);
  const bestWave = Math.max(params.wave, existing?.wave ?? 0);
  const bestKills = Math.max(params.kills, existing?.kills ?? 0);

  const { error: bsErr } = await supabase.from('bombsquad_scores').upsert(
    {
      user_id: params.user.id,
      display_name: cleanName,
      mode: params.mode,
      preset: params.preset,
      score: bestScore,
      wave: bestWave,
      kills: bestKills,
    },
    { onConflict: 'user_id,mode' },
  );

  if (bsErr) {
    return { ok: false, error: bsErr.message };
  }

  const { data: existingOverall } = await supabase
    .from('game_scores')
    .select('score')
    .eq('user_id', params.user.id)
    .eq('game_key', 'bombsquad_mm')
    .maybeSingle();

  const overallBest = Math.max(score, existingOverall?.score ?? 0);
  await supabase.from('game_scores').upsert(
    {
      user_id: params.user.id,
      game_key: 'bombsquad_mm',
      score: overallBest,
    },
    { onConflict: 'user_id,game_key' },
  );

  return { ok: true };
}

/** Explicitly surfaces Supabase errors instead of silently returning [] */
export async function fetchLeaderboard(mode: GameMode): Promise<LeaderboardResult> {
  const { data, error } = await supabase
    .from('bombsquad_scores')
    .select('id, user_id, display_name, mode, preset, score, wave, kills, updated_at')
    .eq('mode', mode)
    .order('score', { ascending: false })
    .limit(20);

  if (error) {
    return { entries: [], error: error.message };
  }
  return { entries: (data ?? []) as LeaderboardEntry[], error: null };
}
