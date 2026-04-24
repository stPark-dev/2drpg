import type { CombatantTemplate } from '../battle/Combatant';

export const enemyTemplates: Record<string, CombatantTemplate> = {
  slime: {
    id: 'slime',
    name: '슬라임',
    textureId: 'slime',
    placeholderColor: 0x6cb8ff,
    stats: {
      maxHp: 30,
      maxMp: 0,
      atk: 8,
      def: 4,
      mag: 0,
      res: 4,
      spd: 28,
      luck: 2,
    },
    expReward: 6,
    goldReward: 4,
  },
  slime_red: {
    id: 'slime_red',
    name: '붉은 슬라임',
    textureId: 'slime',
    placeholderColor: 0xff6e6e,
    stats: {
      maxHp: 42,
      maxMp: 0,
      atk: 11,
      def: 5,
      mag: 0,
      res: 6,
      spd: 34,
      luck: 3,
    },
    expReward: 10,
    goldReward: 6,
  },
};
