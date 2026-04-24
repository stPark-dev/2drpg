import type { Combatant } from './Combatant';
import { hasStatus } from './Combatant';

/**
 * 물리 공격 대미지.
 *   base = max(1, atk - def/2)
 *   variance = random(0.9 ~ 1.1)
 *   defending → × 0.5
 *   critical (luck 기반, 간단 공식) → × 2
 * 결정적 RNG 주입 가능 (세이브/리플레이 대비).
 */
export interface DamageResult {
  damage: number;
  critical: boolean;
  defended: boolean;
}

export interface RNG {
  /** 0..1 */
  next(): number;
}

export class XorShift32 implements RNG {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 1;
  }
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 0xffffffff;
  }
}

export function physicalDamage(
  attacker: Combatant,
  defender: Combatant,
  rng: RNG,
): DamageResult {
  const defending = hasStatus(defender, 'defending');
  const effDef = defending ? defender.stats.def * 2 : defender.stats.def;
  const base = Math.max(1, attacker.stats.atk - Math.floor(effDef / 2));
  const variance = 0.9 + rng.next() * 0.2; // 0.9..1.1

  // 간단 치명타: luck% 확률 (최대 20%)
  const critChance = Math.min(0.2, attacker.stats.luck / 100);
  const critical = rng.next() < critChance;

  let dmg = base * variance;
  if (critical) dmg *= 2;
  if (defending) dmg *= 0.6;

  return {
    damage: Math.max(1, Math.floor(dmg)),
    critical,
    defended: defending,
  };
}

export function fleeChance(party: Combatant[], enemies: Combatant[]): number {
  const partyAvgSpd =
    party.reduce((acc, c) => acc + (c.dead ? 0 : c.stats.spd), 0) /
    Math.max(1, party.filter((c) => !c.dead).length);
  const enemyAvgSpd =
    enemies.reduce((acc, c) => acc + (c.dead ? 0 : c.stats.spd), 0) /
    Math.max(1, enemies.filter((c) => !c.dead).length);
  const ratio = partyAvgSpd / Math.max(1, enemyAvgSpd);
  return Math.max(0.2, Math.min(0.95, 0.5 * ratio + 0.25));
}
