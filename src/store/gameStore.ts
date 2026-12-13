import { create } from 'zustand';
import {
  AccessStatus,
  loadPendingLevel,
  loadPersistedAccessStatus,
  persistAccessStatus,
  persistPendingLevel,
} from '../utils/accessControl';
import { hasLocalProgress, loadLocalProgress } from '../utils/localProgress';
import {
  persistSnapshotLocally,
  redeemPromoOnServer,
  syncProgressAfterLogin,
  upsertRemoteProgress,
  type ProgressSnapshot,
  wipeLocalProgress,
} from '../utils/progressSync';
import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import { sessionAnalytics } from '../utils/sessionAnalytics';

export type GamePhase =
  | 'landing'
  | 'chapterMap'
  | 'dialogue'
  | 'quiz'
  | 'scenarioTest'
  | 'complexTest'
  | 'postTest'
  | 'ending'
  | 'paywall';

interface GameState {
  accessStatus: AccessStatus;
  pendingLevel: number | null;
  promoCode: string | null;
  userId: string | null;
  userEmail: string | null;

  coins: number;
  wisdom: number;

  currentLevel: number;
  currentDialogue: number;
  completedLevels: number[];
  completedScenes: number;
  achievements: string[];

  preTestScore: number;
  postTestScore: number;

  phase: GamePhase;
  showMaterialsPanel: boolean;

  globalCitizensCount: number;
  victimCount: number;

  setPhase: (phase: GamePhase) => void;
  addCoins: (amount: number) => void;
  addWisdom: (amount: number) => void;
  nextLevel: () => void;
  setCurrentDialogue: (index: number) => void;
  completeLevel: (levelId: number) => void;
  trackScene: () => void;
  addAchievement: (achievement: string) => void;
  toggleMaterialsPanel: () => void;
  setPostTestScore: (score: number) => void;
  resetGame: () => void;
  incrementCitizensCount: () => void;

  setAccessStatus: (status: AccessStatus) => void;
  hydrateAccessStatus: () => void;
  hydrateLocalProgress: () => boolean;
  setPendingLevel: (level: number | null) => void;
  activatePromoCode: (code: string) => Promise<{ success: boolean; error?: string }>;
  checkLevelAccess: (levelId: number) => boolean;
  continueFromPaywall: () => void;
  applyProgressSnapshot: (snapshot: ProgressSnapshot) => void;
  persistProgress: () => void;
  syncAfterAuth: (userId: string, email?: string | null) => Promise<void>;
  setAuthUser: (userId: string | null, email?: string | null) => void;
}

function snapshotFromState(state: GameState): ProgressSnapshot {
  return {
    coins: state.coins,
    wisdom: state.wisdom,
    currentLevel: state.currentLevel,
    currentDialogue: state.currentDialogue,
    completedLevels: state.completedLevels,
    completedScenes: state.completedScenes,
    achievements: state.achievements,
    preTestScore: state.preTestScore,
    postTestScore: state.postTestScore,
    accessStatus: state.accessStatus,
    promoCode: state.promoCode,
  };
}

async function pushRemoteIfAuthed(get: () => GameState) {
  const state = get();
  if (!state.userId) return;
  await upsertRemoteProgress(state.userId, snapshotFromState(state));
}

export const useGameStore = create<GameState>((set, get) => ({
  coins: 5,
  wisdom: 0,
  currentLevel: 0,
  currentDialogue: 0,
  completedLevels: [],
  completedScenes: 0,
  achievements: [],
  preTestScore: 0,
  postTestScore: 0,
  phase: 'landing',
  showMaterialsPanel: false,
  globalCitizensCount: 0,
  victimCount: 13495302,

  accessStatus: 'free',
  pendingLevel: null,
  promoCode: null,
  userId: null,
  userEmail: null,

  setPhase: (phase) => {
    set({ phase });
    get().persistProgress();
  },

  addCoins: (amount) => {
    set((state) => ({ coins: Math.max(0, state.coins + amount) }));
    get().persistProgress();
  },

  addWisdom: (amount) => {
    set((state) => ({
      wisdom: Math.max(0, Math.min(100, state.wisdom + amount)),
    }));
    get().persistProgress();
  },

  nextLevel: () => {
    set((state) => ({
      currentLevel: state.currentLevel + 1,
      currentDialogue: 0,
      phase: 'chapterMap',
    }));
    get().persistProgress();
  },

  setCurrentDialogue: (index) => {
    set({ currentDialogue: index });
    get().persistProgress();
  },

  completeLevel: (levelId) => {
    sessionAnalytics.completeLevel(levelId);

    set((state) => {
      if (state.completedLevels.includes(levelId)) {
        return state;
      }
      return {
        completedLevels: [...state.completedLevels, levelId],
      };
    });
    get().persistProgress();
    void pushRemoteIfAuthed(get);
  },

  trackScene: () => {
    set((state) => ({ completedScenes: state.completedScenes + 1 }));
    get().persistProgress();
  },

  addAchievement: (achievement) =>
    set((state) => ({
      achievements: [...state.achievements, achievement],
    })),

  toggleMaterialsPanel: () =>
    set((state) => ({
      showMaterialsPanel: !state.showMaterialsPanel,
    })),

  setPostTestScore: (score) => {
    set({ postTestScore: score });
    const state = get();
    sessionAnalytics.updateFinalStats(state.coins, state.wisdom, state.achievements);
    get().persistProgress();
    void pushRemoteIfAuthed(get);
  },

  incrementCitizensCount: () =>
    set((state) => ({
      globalCitizensCount: state.globalCitizensCount + 1,
    })),

  resetGame: () => {
    sessionAnalytics.endSession();
    wipeLocalProgress();

    set({
      coins: 5,
      wisdom: 0,
      currentLevel: 0,
      currentDialogue: 0,
      completedLevels: [],
      completedScenes: 0,
      achievements: [],
      preTestScore: 0,
      postTestScore: 0,
      phase: 'landing',
      showMaterialsPanel: false,
      accessStatus: loadPersistedAccessStatus(),
      pendingLevel: null,
      // keep promo/paid + auth across restart
    });

    const state = get();
    if (state.accessStatus === 'promo' || state.accessStatus === 'paid') {
      persistAccessStatus(state.accessStatus);
    }
    get().persistProgress();
    void pushRemoteIfAuthed(get);
  },

  setAccessStatus: (status) => {
    persistAccessStatus(status);
    set({ accessStatus: status });
    get().persistProgress();
    void pushRemoteIfAuthed(get);
  },

  hydrateAccessStatus: () => {
    const status = loadPersistedAccessStatus();
    const pendingLevel = loadPendingLevel();
    set({
      ...(status !== 'free' ? { accessStatus: status } : {}),
      ...(pendingLevel !== null ? { pendingLevel } : {}),
    });
  },

  hydrateLocalProgress: () => {
    if (!hasLocalProgress()) return false;
    const local = loadLocalProgress();
    if (!local) return false;

    set({
      coins: local.coins,
      wisdom: local.wisdom,
      currentLevel: local.currentLevel,
      currentDialogue: local.currentDialogue,
      completedLevels: Array.from(new Set(local.completedLevels)),
      completedScenes: local.completedScenes || 0,
      achievements: local.achievements,
      preTestScore: local.preTestScore,
      postTestScore: local.postTestScore,
      accessStatus:
        local.accessStatus === 'promo' || local.accessStatus === 'paid'
          ? local.accessStatus
          : loadPersistedAccessStatus(),
      promoCode: local.promoCode ?? null,
    });

    if (local.accessStatus === 'promo' || local.accessStatus === 'paid') {
      persistAccessStatus(local.accessStatus);
    }
    return true;
  },

  setPendingLevel: (level) => {
    persistPendingLevel(level);
    set({ pendingLevel: level });
  },

  activatePromoCode: async (code) => {
    const result = await redeemPromoOnServer(code);

    if (!result.success) {
      const normalized = code.toLowerCase().trim();
      const err = result.error || '';
      // Local fallback only in development while SQL/RPC may be missing
      if (
        import.meta.env.DEV &&
        normalized === 'buratino' &&
        /сервер недоступен|не настроен|не удалось создать клиент|does not exist|PGRST202|Could not find the function|авторизац|войдите/i.test(
          err
        )
      ) {
        persistAccessStatus('promo');
        set({ accessStatus: 'promo', promoCode: 'buratino' });
        get().persistProgress();
        return { success: true };
      }
      return { success: false, error: err || 'Неверный промокод' };
    }

    persistAccessStatus(result.accessStatus || 'promo');
    set({
      accessStatus: result.accessStatus || 'promo',
      promoCode: code.toLowerCase().trim(),
    });
    get().persistProgress();
    void pushRemoteIfAuthed(get);
    return { success: true };
  },

  checkLevelAccess: (levelId) => {
    const state = get();
    if (levelId <= 2) return true;
    return state.accessStatus === 'promo' || state.accessStatus === 'paid';
  },

  continueFromPaywall: () => {
    const state = get();

    if (state.pendingLevel !== null) {
      persistPendingLevel(null);
      set({
        currentLevel: state.pendingLevel,
        currentDialogue: 0,
        phase: 'chapterMap',
        pendingLevel: null,
      });
    } else {
      set({ phase: 'chapterMap' });
    }
    get().persistProgress();
  },

  applyProgressSnapshot: (snapshot) => {
    set({
      coins: snapshot.coins,
      wisdom: snapshot.wisdom,
      currentLevel: snapshot.currentLevel,
      currentDialogue: snapshot.currentDialogue,
      completedLevels: Array.from(new Set(snapshot.completedLevels)),
      completedScenes: snapshot.completedScenes,
      achievements: snapshot.achievements,
      preTestScore: snapshot.preTestScore,
      postTestScore: snapshot.postTestScore,
      accessStatus: snapshot.accessStatus,
      promoCode: snapshot.promoCode ?? null,
    });
    if (snapshot.accessStatus === 'promo' || snapshot.accessStatus === 'paid') {
      persistAccessStatus(snapshot.accessStatus);
    }
    persistSnapshotLocally(snapshot);
  },

  persistProgress: () => {
    const state = get();
    persistSnapshotLocally(snapshotFromState(state));
  },

  syncAfterAuth: async (userId, email) => {
    set({ userId, userEmail: email ?? null });
    const merged = await syncProgressAfterLogin(userId);
    get().applyProgressSnapshot(merged);
  },

  setAuthUser: (userId, email) => {
    set({ userId, userEmail: email ?? null });
  },
}));

/** Restore session from Supabase on boot */
export async function bootstrapAuthSession(): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session?.user) {
    await useGameStore.getState().syncAfterAuth(session.user.id, session.user.email);
  }

  supabase.auth.onAuthStateChange(async (event, nextSession) => {
    if (event === 'SIGNED_IN' && nextSession?.user) {
      await useGameStore.getState().syncAfterAuth(nextSession.user.id, nextSession.user.email);
    }
    if (event === 'SIGNED_OUT') {
      useGameStore.getState().setAuthUser(null, null);
    }
  });
}
