import type { PartySnapshot } from '../party/Party';
import type { WorldStateSnapshot } from '../event/WorldState';
import type { Facing } from '../render/SpriteAnimation';

export const SAVE_VERSION = 1;

export interface SaveLocation {
  mapId: string;
  tileX: number;
  tileY: number;
  facing: Facing;
}

export interface SaveFile {
  version: number;
  createdAt: number; // epoch ms
  playtimeMs: number;
  party: PartySnapshot;
  world: WorldStateSnapshot;
  location: SaveLocation;
  /** UI 요약용 (슬롯 리스트에서 1줄로 표시). */
  summary?: string;
}

export type SaveSlot = number; // 0..NUM_SLOTS-1, NUM_SLOTS = autosave slot index
export const NUM_SLOTS = 3;
export const AUTOSAVE_SLOT = NUM_SLOTS; // 3 → autosave

const STORAGE_PREFIX = '2drpg:save:v1:';

function keyFor(slot: SaveSlot): string {
  return slot === AUTOSAVE_SLOT
    ? `${STORAGE_PREFIX}auto`
    : `${STORAGE_PREFIX}slot${slot}`;
}

/**
 * localStorage에 세이브 파일을 직렬화/역직렬화.
 * 저장 실패(권한/용량)는 예외로 throw — 호출 측에서 try/catch로 UI 피드백.
 */
export class SaveService {
  static hasStorage(): boolean {
    return typeof localStorage !== 'undefined';
  }

  static save(slot: SaveSlot, file: Omit<SaveFile, 'version' | 'createdAt'>): SaveFile {
    if (!SaveService.hasStorage()) throw new Error('localStorage 사용 불가');
    const full: SaveFile = {
      version: SAVE_VERSION,
      createdAt: Date.now(),
      ...file,
    };
    localStorage.setItem(keyFor(slot), JSON.stringify(full));
    return full;
  }

  static load(slot: SaveSlot): SaveFile | null {
    if (!SaveService.hasStorage()) return null;
    const raw = localStorage.getItem(keyFor(slot));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as SaveFile;
      if (parsed.version !== SAVE_VERSION) {
        console.warn(`save slot ${slot}: 버전 불일치 (${parsed.version} vs ${SAVE_VERSION}), 무시`);
        return null;
      }
      return parsed;
    } catch (e) {
      console.warn(`save slot ${slot}: 파싱 실패`, e);
      return null;
    }
  }

  static remove(slot: SaveSlot): void {
    if (!SaveService.hasStorage()) return;
    localStorage.removeItem(keyFor(slot));
  }

  static list(): Array<{ slot: SaveSlot; file: SaveFile | null; isAutosave: boolean }> {
    const out: Array<{ slot: SaveSlot; file: SaveFile | null; isAutosave: boolean }> = [];
    for (let i = 0; i < NUM_SLOTS; i++) {
      out.push({ slot: i, file: SaveService.load(i), isAutosave: false });
    }
    out.push({ slot: AUTOSAVE_SLOT, file: SaveService.load(AUTOSAVE_SLOT), isAutosave: true });
    return out;
  }

  /** 슬롯 라벨 (UI용). */
  static slotLabel(slot: SaveSlot): string {
    return slot === AUTOSAVE_SLOT ? '자동저장' : `슬롯 ${slot + 1}`;
  }
}

export function formatSaveTime(epochMs: number): string {
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatPlaytime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
