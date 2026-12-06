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
});

export interface PlayerProfile {
  id: string;
  email: string | null;
  display_name: string | null;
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

/**
 * Saves the player's best score to:
 * 1) public.bombsquad_scores (per-mode public leaderboard, only keeps highest score)
 * 2) public.game_scores (Myat Digital unified game_scores table, game_key = 'bombsquad_mm')
 */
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

  // 1. Check existing best in bombsquad_scores for this user + mode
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

  // 2. Also sync personal overall high score to Myat Digital's existing game_scores table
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

export async function fetchLeaderboard(mode: GameMode): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase
    .from('bombsquad_scores')
    .select('id, user_id, display_name, mode, preset, score, wave, kills, updated_at')
    .eq('mode', mode)
    .order('score', { ascending: false })
    .limit(20);

  if (error || !data) return [];
  return data as LeaderboardEntry[];
}
