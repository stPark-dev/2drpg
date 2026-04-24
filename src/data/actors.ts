import type { CombatantTemplate } from '../battle/Combatant';

/**
 * 플레이어 파티 템플릿. 스탯 + 스프라이트 참조.
 * 실제 런타임 파티(HP 현황, 장비 등)는 세이브가 붙는 Phase 6에서 별도 저장.
 */
export const partyTemplates: Record<string, CombatantTemplate> = {
  hero: {
    id: 'hero',
    name: '주인공',
    textureId: 'man',
    // frame 크기는 전투에서도 맞춰 써야 하므로 필요 시 manifest 기반으로 FieldScene에서 주입 가능.
    // 여기서는 BattleScene이 manifest 로드 후 덮어씌울 예정.
    stats: {
      maxHp: 120,
      maxMp: 20,
      atk: 18,
      def: 10,
      mag: 6,
      res: 8,
      spd: 48,
      luck: 8,
    },
  },
  partner: {
    id: 'partner',
    name: '미아',
    textureId: 'woman',
    stats: {
      maxHp: 95,
      maxMp: 40,
      atk: 12,
      def: 8,
      mag: 14,
      res: 12,
      spd: 56,
      luck: 10,
    },
  },
};
