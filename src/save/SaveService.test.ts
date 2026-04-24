import { beforeEach, describe, expect, it } from 'vitest';
import { AUTOSAVE_SLOT, NUM_SLOTS, SaveService, formatPlaytime } from './SaveService';
import type { SaveFile } from './SaveService';

const fakeFile = (overrides: Partial<Omit<SaveFile, 'version' | 'createdAt'>> = {}) => ({
  playtimeMs: 1000,
  party: { members: [], gold: 0 },
  world: { flags: {}, variables: {} },
  location: { mapId: 'sample', tileX: 1, tileY: 2, facing: 'down' as const },
  summary: 'test',
  ...overrides,
});

describe('SaveService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('save + load roundtrip', () => {
    const saved = SaveService.save(0, fakeFile());
    expect(saved.version).toBe(1);
    expect(saved.createdAt).toBeGreaterThan(0);

    const loaded = SaveService.load(0);
    expect(loaded).not.toBeNull();
    expect(loaded!.location.tileX).toBe(1);
    expect(loaded!.location.tileY).toBe(2);
    expect(loaded!.summary).toBe('test');
  });

  it('load returns null for empty slot', () => {
    expect(SaveService.load(2)).toBeNull();
  });

  it('list returns NUM_SLOTS + 1 (autosave) entries', () => {
    SaveService.save(0, fakeFile({ summary: 'slot 0' }));
    SaveService.save(AUTOSAVE_SLOT, fakeFile({ summary: 'auto' }));
    const rows = SaveService.list();
    expect(rows).toHaveLength(NUM_SLOTS + 1);
    expect(rows[0]!.file?.summary).toBe('slot 0');
    expect(rows[0]!.isAutosave).toBe(false);
    expect(rows[NUM_SLOTS]!.isAutosave).toBe(true);
    expect(rows[NUM_SLOTS]!.file?.summary).toBe('auto');
  });

  it('remove clears a slot', () => {
    SaveService.save(1, fakeFile());
    expect(SaveService.load(1)).not.toBeNull();
    SaveService.remove(1);
    expect(SaveService.load(1)).toBeNull();
  });

  it('load returns null for mismatched version', () => {
    const file = SaveService.save(0, fakeFile());
    // 외부에서 version을 조작
    const raw = localStorage.getItem('2drpg:save:v1:slot0');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    parsed.version = 999;
    localStorage.setItem('2drpg:save:v1:slot0', JSON.stringify(parsed));
    expect(SaveService.load(0)).toBeNull();
    // 원복
    localStorage.setItem('2drpg:save:v1:slot0', JSON.stringify(file));
  });

  it('slotLabel returns Korean labels', () => {
    expect(SaveService.slotLabel(0)).toBe('슬롯 1');
    expect(SaveService.slotLabel(AUTOSAVE_SLOT)).toBe('자동저장');
  });

  it('formatPlaytime formats h:mm:ss', () => {
    expect(formatPlaytime(0)).toBe('0:00:00');
    expect(formatPlaytime(65_000)).toBe('0:01:05');
    expect(formatPlaytime(3_600_000 + 61_000)).toBe('1:01:01');
  });
});
