import type { CombatantTemplate } from '../battle/Combatant';
import { enemyTemplates } from './enemies';

/**
 * 조우(troop) 정의: 전투에 등장하는 적 편성.
 * BattleEngine이 이 배열을 받아 Combatant 인스턴스를 만든다.
 */
export const troops: Record<string, CombatantTemplate[]> = {
  slime_pair: [enemyTemplates['slime']!, enemyTemplates['slime']!],
  slime_mixed: [enemyTemplates['slime']!, enemyTemplates['slime_red']!],
  boss_redslime: [enemyTemplates['slime_red']!, enemyTemplates['slime_red']!],
};
