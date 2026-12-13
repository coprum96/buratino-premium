import { getSupabaseBrowserClient, isSupabaseConfigured } from '../lib/supabaseClient';
import type { AccessStatus } from './accessControl';
import {
  clearLocalProgress,
  loadLocalProgress,
  saveLocalProgress,
  type LocalProgress,
} from './localProgress';

export interface ProgressRow {
  user_id: string;
  completed_levels: number[];
  test_results: Record<string, unknown>;
  wisdom: number;
  coins: number;
  access_status: AccessStatus;
  promo_code: string | null;
  current_level: number;
  current_dialogue: number;
  completed_scenes: number;
  achievements: string[];
  pre_test_score: number;
  post_test_score: number;
  updated_at: string;
}

export type ProgressSnapshot = {
  coins: number;
  wisdom: number;
  currentLevel: number;
  currentDialogue: number;
  completedLevels: number[];
  completedScenes: number;
  achievements: string[];
  preTestScore: number;
  postTestScore: number;
  accessStatus: AccessStatus;
  promoCode?: string | null;
};

function toLocal(snapshot: ProgressSnapshot): Omit<LocalProgress, 'updatedAt'> {
  return {
    coins: snapshot.coins,
    wisdom: snapshot.wisdom,
    currentLevel: snapshot.currentLevel,
    currentDialogue: snapshot.currentDialogue,
    completedLevels: snapshot.completedLevels,
    completedScenes: snapshot.completedScenes,
    achievements: snapshot.achievements,
    preTestScore: snapshot.preTestScore,
    postTestScore: snapshot.postTestScore,
    accessStatus: snapshot.accessStatus,
    promoCode: snapshot.promoCode ?? null,
  };
}

function mergeProgress(local: ProgressSnapshot, remote: ProgressSnapshot): ProgressSnapshot {
  const completedLevels = Array.from(
    new Set([...local.completedLevels, ...remote.completedLevels])
  ).sort((a, b) => a - b);

  // Entitlements: remote is source of truth when present.
  // Local promo/paid may fill in only if remote is still free (first bind after verified purchase/promo).
  const accessStatus: AccessStatus =
    remote.accessStatus === 'paid' || remote.accessStatus === 'promo'
      ? remote.accessStatus
      : local.accessStatus === 'paid' || local.accessStatus === 'promo'
        ? local.accessStatus
        : 'free';

  return {
    coins: Math.max(local.coins, remote.coins),
    wisdom: Math.max(local.wisdom, remote.wisdom),
    currentLevel: Math.max(local.currentLevel, remote.currentLevel),
    currentDialogue:
      local.currentLevel === remote.currentLevel
        ? Math.max(local.currentDialogue, remote.currentDialogue)
        : local.currentLevel > remote.currentLevel
          ? local.currentDialogue
          : remote.currentDialogue,
    completedLevels,
    completedScenes: Math.max(local.completedScenes, remote.completedScenes),
    achievements: Array.from(new Set([...local.achievements, ...remote.achievements])),
    preTestScore: Math.max(local.preTestScore, remote.preTestScore),
    postTestScore: Math.max(local.postTestScore, remote.postTestScore),
    accessStatus,
    promoCode: remote.promoCode || local.promoCode || null,
  };
}

function rowToSnapshot(row: ProgressRow): ProgressSnapshot {
  return {
    coins: row.coins ?? 5,
    wisdom: row.wisdom ?? 0,
    currentLevel: row.current_level ?? 0,
    currentDialogue: row.current_dialogue ?? 0,
    completedLevels: Array.isArray(row.completed_levels) ? row.completed_levels : [],
    completedScenes: row.completed_scenes ?? 0,
    achievements: Array.isArray(row.achievements) ? row.achievements : [],
    preTestScore: row.pre_test_score ?? 0,
    postTestScore: row.post_test_score ?? 0,
    accessStatus: (row.access_status as AccessStatus) || 'free',
    promoCode: row.promo_code,
  };
}

export async function fetchRemoteProgress(userId: string): Promise<ProgressSnapshot | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('progress')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return rowToSnapshot(data as ProgressRow);
}

export async function upsertRemoteProgress(
  userId: string,
  snapshot: ProgressSnapshot,
  testResults: Record<string, unknown> = {}
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { ok: false, error: 'Supabase не настроен' };

  const mergedTestResults: Record<string, unknown> = { ...testResults };
  if (snapshot.postTestScore > 0) {
    mergedTestResults.post = {
      score: snapshot.postTestScore,
      total: 10,
      at: new Date().toISOString(),
    };
  }

  // Do NOT write access_status / promo_code here — RLS freezes them; use RPCs instead.
  const { error } = await supabase.from('progress').upsert(
    {
      user_id: userId,
      completed_levels: snapshot.completedLevels,
      test_results: mergedTestResults,
      wisdom: snapshot.wisdom,
      coins: snapshot.coins,
      current_level: snapshot.currentLevel,
      current_dialogue: snapshot.currentDialogue,
      completed_scenes: snapshot.completedScenes,
      achievements: snapshot.achievements,
      pre_test_score: snapshot.preTestScore,
      post_test_score: snapshot.postTestScore,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) return { ok: false, error: error.message };

  if (snapshot.accessStatus === 'paid') {
    await supabase.rpc('mark_access_paid');
  }

  return { ok: true };
}

export async function syncProgressAfterLogin(userId: string): Promise<ProgressSnapshot> {
  const localRaw = loadLocalProgress();
  const local: ProgressSnapshot = localRaw
    ? {
        coins: localRaw.coins,
        wisdom: localRaw.wisdom,
        currentLevel: localRaw.currentLevel,
        currentDialogue: localRaw.currentDialogue,
        completedLevels: localRaw.completedLevels,
        completedScenes: localRaw.completedScenes,
        achievements: localRaw.achievements,
        preTestScore: localRaw.preTestScore,
        postTestScore: localRaw.postTestScore,
        accessStatus: localRaw.accessStatus,
        promoCode: localRaw.promoCode,
      }
    : {
        coins: 5,
        wisdom: 0,
        currentLevel: 0,
        currentDialogue: 0,
        completedLevels: [],
        completedScenes: 0,
        achievements: [],
        preTestScore: 0,
        postTestScore: 0,
        accessStatus: 'free',
        promoCode: null,
      };

  const remote = await fetchRemoteProgress(userId);
  const merged = remote ? mergeProgress(local, remote) : local;

  await upsertRemoteProgress(userId, merged);
  saveLocalProgress(toLocal(merged));
  return merged;
}

export function persistSnapshotLocally(snapshot: ProgressSnapshot): void {
  saveLocalProgress(toLocal(snapshot));
}

export function wipeLocalProgress(): void {
  clearLocalProgress();
}

export async function redeemPromoOnServer(code: string): Promise<{
  success: boolean;
  accessStatus?: AccessStatus;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Сервер недоступен. Проверьте подключение Supabase.' };
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return { success: false, error: 'Не удалось создать клиент Supabase.' };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return {
      success: false,
      error: 'Чтобы активировать промокод, войдите по email (кнопка «Продолжить на другом устройстве»).',
    };
  }

  const { data, error } = await supabase.rpc('redeem_promo_code', {
    p_code: code,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  const result = data as { success?: boolean; access_status?: AccessStatus; error?: string } | null;
  if (!result?.success) {
    return { success: false, error: result?.error || 'Неверный промокод' };
  }

  return {
    success: true,
    accessStatus: result.access_status || 'promo',
  };
}

export async function submitAnonymousSurvey(payload: {
  age: string;
  gender: string;
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { ok: false, error: 'Supabase не настроен' };

  const { error } = await supabase.from('survey_responses').insert({
    age_range: payload.age,
    gender: payload.gender,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function requestMagicLink(email: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { ok: false, error: 'Supabase не настроен' };

  const redirectTo = `${window.location.origin}/?auth=magic`;
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: redirectTo },
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function requestCertificate(payload: {
  email: string;
  recipientName?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  certificateNumber?: string;
  reused?: boolean;
}> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return { ok: false, error: 'Supabase не настроен' };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return {
      ok: false,
      error: 'Войдите по email (magic link), чтобы получить сертификат.',
    };
  }

  try {
    const response = await fetch('/api/certificate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        email: payload.email.trim().toLowerCase(),
        recipientName: payload.recipientName?.trim() || undefined,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      return {
        ok: false,
        error: data.error || 'Не удалось выдать сертификат. Попробуйте ещё раз.',
      };
    }

    return {
      ok: true,
      certificateNumber: data.certificateNumber as string | undefined,
      reused: Boolean(data.reused),
    };
  } catch {
    return { ok: false, error: 'Нет связи. Проверьте интернет и повторите отправку.' };
  }
}
