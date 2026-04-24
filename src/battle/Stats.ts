/**
 * 전투 스탯. Combatant의 기반 능력치.
 *  hp/mp: 현재/최대
 *  atk  : 물리 공격력
 *  def  : 물리 방어력
 *  mag  : 마법 공격력 (Phase 5b 스킬용)
 *  res  : 마법 저항
 *  spd  : 속도 — ATB 충전 속도 비례
 *  luck : 치명/회피 (Phase 5b+)
 */
export interface BaseStats {
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  mag: number;
  res: number;
  spd: number;
  luck: number;
}

export interface RuntimeStats extends BaseStats {
  hp: number;
  mp: number;
}

export function initRuntimeStats(base: BaseStats): RuntimeStats {
  return { ...base, hp: base.maxHp, mp: base.maxMp };
}

/** ATB 게이지 설정: 0..ATB_MAX. rate_per_sec = spd × ATB_SPEED_FACTOR. */
export const ATB_MAX = 1000;
export const ATB_SPEED_FACTOR = 4; // spd=50 → 200/sec → 5초에 가득
