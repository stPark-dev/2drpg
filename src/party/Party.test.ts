import { describe, expect, it } from 'vitest';
import {
  applyBattleResult,
  applyCurrentStats,
  createDefaultParty,
  fullRestore,
  partyToTemplates,
  restoreParty,
  snapshotParty,
} from './Party';
import { createCombatant } from '../battle/Combatant';
import { partyTemplates } from '../data/actors';

describe('Party', () => {
  it('createDefaultParty gives full HP/MP members', () => {
    const p = createDefaultParty();
    expect(p.members).toHaveLength(2);
    for (const m of p.members) {
      expect(m.hp).toBe(m.stats.maxHp);
      expect(m.mp).toBe(m.stats.maxMp);
      expect(m.level).toBe(1);
      expect(m.exp).toBe(0);
    }
    expect(p.gold).toBe(0);
  });

  it('partyToTemplates returns CombatantTemplate[]', () => {
    const p = createDefaultParty();
    const tpls = partyToTemplates(p);
    expect(tpls).toHaveLength(2);
    expect(tpls[0]!.id).toBe('hero');
    expect(tpls[1]!.id).toBe('partner');
    expect(tpls[0]!.stats.maxHp).toBe(partyTemplates.hero!.stats.maxHp);
  });

  it('applyCurrentStats overrides combatant HP/MP from party', () => {
    const p = createDefaultParty();
    p.members[0]!.hp = 30;
    p.members[1]!.mp = 5;
    const tpls = partyToTemplates(p);
    const combatants = tpls.map((t, i) => createCombatant(t, 'party', i));
    applyCurrentStats(p, combatants);
    expect(combatants[0]!.stats.hp).toBe(30);
    expect(combatants[1]!.stats.mp).toBe(5);
  });

  it('applyCurrentStats marks dead when hp=0', () => {
    const p = createDefaultParty();
    p.members[0]!.hp = 0;
    const combatants = partyToTemplates(p).map((t, i) => createCombatant(t, 'party', i));
    applyCurrentStats(p, combatants);
    expect(combatants[0]!.dead).toBe(true);
  });

  it('applyBattleResult distributes exp to living members on victory', () => {
    const p = createDefaultParty();
    const combatants = partyToTemplates(p).map((t, i) => createCombatant(t, 'party', i));
    combatants[0]!.stats.hp = 50;
    combatants[1]!.stats.hp = 40;
    applyBattleResult(p, combatants, { outcome: 'victory', expGained: 10, goldGained: 5 });
    expect(p.members[0]!.exp).toBe(5);
    expect(p.members[1]!.exp).toBe(5);
    expect(p.gold).toBe(5);
    expect(p.members[0]!.hp).toBe(50);
    expect(p.members[1]!.hp).toBe(40);
  });

  it('applyBattleResult revives dead members to 1 HP on defeat', () => {
    const p = createDefaultParty();
    const combatants = partyToTemplates(p).map((t, i) => createCombatant(t, 'party', i));
    combatants[0]!.stats.hp = 0;
    combatants[1]!.stats.hp = 0;
    applyBattleResult(p, combatants, { outcome: 'defeat', expGained: 0, goldGained: 0 });
    expect(p.members[0]!.hp).toBe(1);
    expect(p.members[1]!.hp).toBe(1);
    expect(p.gold).toBe(0);
  });

  it('fullRestore heals all members to full HP/MP', () => {
    const p = createDefaultParty();
    p.members[0]!.hp = 1;
    p.members[1]!.mp = 0;
    fullRestore(p);
    expect(p.members[0]!.hp).toBe(p.members[0]!.stats.maxHp);
    expect(p.members[1]!.mp).toBe(p.members[1]!.stats.maxMp);
  });

  it('snapshot → restore is lossless', () => {
    const p = createDefaultParty();
    p.members[0]!.level = 5;
    p.members[0]!.exp = 42;
    p.members[0]!.hp = 17;
    p.gold = 999;
    const snap = snapshotParty(p);
    const restored = restoreParty(snap);
    expect(restored.gold).toBe(999);
    expect(restored.members[0]!.level).toBe(5);
    expect(restored.members[0]!.exp).toBe(42);
    expect(restored.members[0]!.hp).toBe(17);
    // 깊은 복사 확인 (snapshot 변경이 restored에 영향 없음)
    snap.members[0]!.hp = 0;
    expect(restored.members[0]!.hp).toBe(17);
  });
});
