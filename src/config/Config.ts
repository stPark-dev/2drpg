/**
 * 전역 설정 싱글턴. localStorage에 영속.
 *  - textSpeed: 대사 타자 속도 (DialogueRunner가 읽음)
 *  - masterVolume / bgmVolume / sfxVolume: Phase 7에서 실제로 사용 예정 (현재 저장만)
 */
export type TextSpeed = 'slow' | 'normal' | 'fast';

export interface ConfigState {
  textSpeed: TextSpeed;
  masterVolume: number; // 0..1
  bgmVolume: number;
  sfxVolume: number;
}

const STORAGE_KEY = '2drpg:config:v1';

const DEFAULT_CONFIG: ConfigState = {
  textSpeed: 'normal',
  masterVolume: 0.8,
  bgmVolume: 0.7,
  sfxVolume: 0.9,
};

/** 타자 속도별 ms/char. DialogueRunner의 기본이 25ms이므로 normal과 일치. */
export const TEXT_SPEED_MS: Record<TextSpeed, number> = {
  slow: 45,
  normal: 25,
  fast: 8,
};

let current: ConfigState = loadFromStorage();

function loadFromStorage(): ConfigState {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_CONFIG };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ConfigState>;
    return {
      textSpeed:
        parsed.textSpeed === 'slow' || parsed.textSpeed === 'fast' ? parsed.textSpeed : 'normal',
      masterVolume: clamp01(parsed.masterVolume ?? DEFAULT_CONFIG.masterVolume),
      bgmVolume: clamp01(parsed.bgmVolume ?? DEFAULT_CONFIG.bgmVolume),
      sfxVolume: clamp01(parsed.sfxVolume ?? DEFAULT_CONFIG.sfxVolume),
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function clamp01(v: number): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

export function getConfig(): ConfigState {
  return current;
}

export function setConfig(patch: Partial<ConfigState>): void {
  current = {
    ...current,
    ...patch,
    masterVolume: patch.masterVolume !== undefined ? clamp01(patch.masterVolume) : current.masterVolume,
    bgmVolume: patch.bgmVolume !== undefined ? clamp01(patch.bgmVolume) : current.bgmVolume,
    sfxVolume: patch.sfxVolume !== undefined ? clamp01(patch.sfxVolume) : current.sfxVolume,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // 무시 (SSR/프라이빗 모드)
  }
}

export function getTextSpeedMs(): number {
  return TEXT_SPEED_MS[current.textSpeed];
}
