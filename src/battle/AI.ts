import type { Action } from './Action';
import type { Combatant } from './Combatant';
import { isAlive } from './Combatant';
import type { RNG } from './DamageFormula';

/**
 * 적 AI. Phase 5a: 가중 무작위로 살아있는 아군(플레이어 파티) 1명에게 공격.
 * Phase 5b+: HP 기반 우선순위, 스킬 선택 등 확장 예정.
 */
export function chooseEnemyAction(self: Combatant, party: Combatant[], rng: RNG): Action {
  const targets = party.filter(isAlive);
  if (targets.length === 0) {
    // fallback: 아무나 (실제로는 승리 감지가 먼저 일어나야 함)
    return { kind: 'defend', actorId: self.id };
  }
  // 약한 HP 쪽에 가중치 (60%: HP 낮은 타깃, 40%: 무작위)
  const weights = targets.map((t) => {
    const hpPct = t.stats.hp / t.stats.maxHp;
    return 0.4 + (1 - hpPct) * 0.6;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng.next() * total;
  let idx = 0;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!;
    if (r <= 0) {
      idx = i;
      break;
    }
  }
  const target = targets[idx]!;
  const targetIdx = party.indexOf(target);
  return {
    kind: 'attack',
    actorId: self.id,
    target: { scope: 'single-ally', allyIdx: targetIdx },
  };
}
