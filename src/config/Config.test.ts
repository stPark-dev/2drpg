import { beforeEach, describe, expect, it } from 'vitest';
import { getConfig, getTextSpeedMs, setConfig } from './Config';

describe('Config', () => {
  beforeEach(() => {
    localStorage.clear();
    // 모듈 싱글턴을 초기값으로 되돌리기 위해 기본값으로 저장
    setConfig({
      textSpeed: 'normal',
      masterVolume: 0.8,
      bgmVolume: 0.7,
      sfxVolume: 0.9,
    });
  });

  it('defaults are applied', () => {
    localStorage.clear();
    // Config module already imported; can only check current state
    const cfg = getConfig();
    expect(['slow', 'normal', 'fast']).toContain(cfg.textSpeed);
    expect(cfg.masterVolume).toBeGreaterThanOrEqual(0);
    expect(cfg.masterVolume).toBeLessThanOrEqual(1);
  });

  it('setConfig persists textSpeed to localStorage', () => {
    setConfig({ textSpeed: 'fast' });
    expect(getConfig().textSpeed).toBe('fast');
    const raw = localStorage.getItem('2drpg:config:v1');
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).textSpeed).toBe('fast');
  });

  it('getTextSpeedMs maps speed tier', () => {
    setConfig({ textSpeed: 'slow' });
    expect(getTextSpeedMs()).toBe(45);
    setConfig({ textSpeed: 'normal' });
    expect(getTextSpeedMs()).toBe(25);
    setConfig({ textSpeed: 'fast' });
    expect(getTextSpeedMs()).toBe(8);
  });

  it('volume values are clamped to [0, 1]', () => {
    setConfig({ masterVolume: 1.5 });
    expect(getConfig().masterVolume).toBe(1);
    setConfig({ bgmVolume: -0.2 });
    expect(getConfig().bgmVolume).toBe(0);
  });
});
