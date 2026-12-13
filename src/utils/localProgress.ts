import type { AccessStatus } from './accessControl';

const PROGRESS_KEY = 'gd_local_progress_v1';

export interface LocalProgress {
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
  updatedAt: number;
}

export function loadLocalProgress(): LocalProgress | null {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as LocalProgress;
    if (!data || typeof data.updatedAt !== 'number') return null;
    return data;
  } catch {
    return null;
  }
}

export function saveLocalProgress(progress: Omit<LocalProgress, 'updatedAt'>): void {
  try {
    const payload: LocalProgress = { ...progress, updatedAt: Date.now() };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function clearLocalProgress(): void {
  try {
    localStorage.removeItem(PROGRESS_KEY);
  } catch {
    // ignore
  }
}

export function hasLocalProgress(): boolean {
  const p = loadLocalProgress();
  if (!p) return false;
  return (
    p.completedLevels.length > 0 ||
    p.completedScenes > 0 ||
    p.currentLevel > 0 ||
    p.wisdom > 0 ||
    p.currentDialogue > 0
  );
}
