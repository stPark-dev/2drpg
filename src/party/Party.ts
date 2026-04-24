import type { BaseStats } from '../battle/Stats';
import type { CombatantTemplate } from '../battle/Combatant';
import type { Combatant } from '../battle/Combatant';
import { partyTemplates } from '../data/actors';

/**
 * 파티 멤버의 런타임 상태. 템플릿의 기본 스탯 위에 현재 HP/MP + 레벨/EXP를 올린다.
 * 전투 종료 후 BattleEngine의 Combatant를 여기로 반영해 필드로 상태가 이어진다.
 */
export interface PartyMember {
  /** partyTemplates의 키 (예: 'hero', 'partner') */
  readonly templateId: string;
  name: string;
  level: number;
  exp: number;
  hp: number;
  mp: number;
  /** 현재 능력치(레벨업으로 템플릿 기본값보다 증가 가능; Phase 8). */
  stats: BaseStats;
}

export interface PartyState {
  members: PartyMember[];
  gold: number;
}

export interface PartySnapshot {
  members: Array<{
    templateId: string;
    name: string;
    level: number;
    exp: number;
    hp: number;
    mp: number;
    stats: BaseStats;
  }>;
  gold: number;
}

/** 기본 파티: hero + partner (partyTemplates 기반, HP/MP 풀). */
export function createDefaultParty(): PartyState {
  const ids = ['hero', 'partner'];
  return {
    members: ids.map((id) => {
      const tpl = partyTemplates[id];
      if (!tpl) throw new Error(`partyTemplates에 '${id}'가 없습니다`);
      return {
        templateId: id,
        name: tpl.name,
        level: 1,
        exp: 0,
        hp: tpl.stats.maxHp,
        mp: tpl.stats.maxMp,
        stats: { ...tpl.stats },
      };
    }),
    gold: 0,
  };
}

/**
 * 파티 멤버 → BattleEngine용 CombatantTemplate 목록.
 * 현재 HP/MP는 BattleEngine에서 createCombatant가 maxHp/MP로 초기화하므로,
 * 별도로 applyCurrentStats로 시작 직후 덮어씌운다.
 */
export function partyToTemplates(party: PartyState): CombatantTemplate[] {
  return party.members.map((m) => {
    const base = partyTemplates[m.templateId];
    if (!base) throw new Error(`partyTemplates에 '${m.templateId}'가 없습니다`);
    return {
      ...base,
      name: m.name,
      stats: { ...m.stats },
    };
  });
}

/** 전투 시작 시 createCombatant가 생성한 파티 Combatant들에 현재 HP/MP를 덮어씌운다. */
export function applyCurrentStats(
  party: PartyState,
  partyCombatants: readonly Combatant[],
): void {
  for (let i = 0; i < partyCombatants.length; i++) {
    const m = party.members[i];
    const c = partyCombatants[i];
    if (!m || !c) continue;
    c.stats.hp = Math.min(m.hp, c.stats.maxHp);
    c.stats.mp = Math.min(m.mp, c.stats.maxMp);
    c.dead = c.stats.hp <= 0;
  }
}

/**
 * 전투 후 파티 상태를 반영.
 *  - 각 멤버의 hp/mp를 전투 종료 시점의 Combatant로 복사
 *  - 승리라면 EXP/GOLD 분배 (생존자에게 균등; 전멸 시 미반영)
 *  - 사망한 멤버는 hp=1로 회복(게임오버 회피용 — 필요 시 규칙 조정)
 */
export interface ApplyBattleOpts {
  outcome: 'victory' | 'defeat' | 'fled';
  expGained: number;
  goldGained: number;
}

export function applyBattleResult(
  party: PartyState,
  partyCombatants: readonly Combatant[],
  opts: ApplyBattleOpts,
): void {
  for (let i = 0; i < partyCombatants.length; i++) {
    const m = party.members[i];
    const c = partyCombatants[i];
    if (!m || !c) continue;
    m.hp = Math.max(0, c.stats.hp);
    m.mp = Math.max(0, c.stats.mp);
  }
  if (opts.outcome === 'victory') {
    const alive = party.members.filter((m) => m.hp > 0);
    if (alive.length > 0) {
      const share = Math.floor(opts.expGained / alive.length);
      for (const m of alive) m.exp += share;
    }
    party.gold += opts.goldGained;
  }
  if (opts.outcome === 'defeat') {
    for (const m of party.members) {
      if (m.hp <= 0) m.hp = 1; // 임시 규칙: 전멸해도 1 HP로 회복해 복귀
    }
  }
}

/** 여관/회복 이벤트용. 전원 풀 HP/MP. */
export function fullRestore(party: PartyState): void {
  for (const m of party.members) {
    m.hp = m.stats.maxHp;
    m.mp = m.stats.maxMp;
  }
}

export function snapshotParty(party: PartyState): PartySnapshot {
  return {
    gold: party.gold,
    members: party.members.map((m) => ({
      templateId: m.templateId,
      name: m.name,
      level: m.level,
      exp: m.exp,
      hp: m.hp,
      mp: m.mp,
      stats: { ...m.stats },
    })),
  };
}

export function restoreParty(snap: PartySnapshot): PartyState {
  return {
    gold: snap.gold,
    members: snap.members.map((m) => ({
      templateId: m.templateId,
      name: m.name,
      level: m.level,
      exp: m.exp,
      hp: m.hp,
      mp: m.mp,
      stats: { ...m.stats },
    })),
  };
}
