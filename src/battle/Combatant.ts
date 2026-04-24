import { ATB_MAX, initRuntimeStats, type BaseStats, type RuntimeStats } from './Stats';

export type CombatantSide = 'party' | 'enemy';

export interface CombatantTemplate {
  id: string;            // 데이터 식별자 (예: 'slime', 'player_hero')
  name: string;          // 표시명
  textureId?: string;    // 스프라이트 ID (로드되어 있어야 함). 없으면 색 사각형
  frameW?: number;
  frameH?: number;
  drawW?: number;
  drawH?: number;
  /** 자리매김 색상 (textureId 없을 때). */
  placeholderColor?: number;
  stats: BaseStats;
  skills?: string[];     // Phase 5b 연결
  /** 드랍 */
  expReward?: number;
  goldReward?: number;
}

export type StatusEffect =
  | { kind: 'defending' }        // 이번 턴 방어 중 (def 2배 근사)
  | { kind: 'poison'; turns: number; dmgPerTurn: number };

export interface Combatant {
  id: string;             // 인스턴스 ID (tpl.id + index)
  tpl: CombatantTemplate;
  side: CombatantSide;
  stats: RuntimeStats;
  atbGauge: number;       // 0..ATB_MAX
  statuses: StatusEffect[];
  /** 사망 여부. hp<=0이면 true로 고정. */
  dead: boolean;
  /** 렌더 용 슬롯 인덱스 (아군 0/1, 적 0/1). */
  slot: number;
}

export function createCombatant(
  tpl: CombatantTemplate,
  side: CombatantSide,
  slot: number,
): Combatant {
  const stats = initRuntimeStats(tpl.stats);
  return {
    id: `${tpl.id}#${slot}`,
    tpl,
    side,
    stats,
    atbGauge: 0,
    statuses: [],
    dead: false,
    slot,
  };
}

export function isAlive(c: Combatant): boolean {
  return !c.dead && c.stats.hp > 0;
}

export function isAtbReady(c: Combatant): boolean {
  return isAlive(c) && c.atbGauge >= ATB_MAX;
}

export function hasStatus(c: Combatant, kind: StatusEffect['kind']): boolean {
  return c.statuses.some((s) => s.kind === kind);
}

export function removeStatus(c: Combatant, kind: StatusEffect['kind']): void {
  c.statuses = c.statuses.filter((s) => s.kind !== kind);
}
