/**
 * 전투 액션 DSL.
 * Phase 5a: Attack / Defend / Flee 구현.
 * Phase 5b: Skill / Item 확장.
 */

export type ActionKind = 'attack' | 'defend' | 'flee' | 'skill' | 'item';

export type TargetScope =
  | { scope: 'single-enemy'; enemyIdx: number }
  | { scope: 'single-ally'; allyIdx: number }
  | { scope: 'all-enemies' }
  | { scope: 'all-allies' }
  | { scope: 'self' };

export interface AttackAction {
  kind: 'attack';
  actorId: string;
  target: TargetScope;
}

export interface DefendAction {
  kind: 'defend';
  actorId: string;
}

export interface FleeAction {
  kind: 'flee';
  actorId: string;
}

export interface SkillAction {
  kind: 'skill';
  actorId: string;
  skillId: string;
  target: TargetScope;
}

export interface ItemAction {
  kind: 'item';
  actorId: string;
  itemId: string;
  target: TargetScope;
}

export type Action = AttackAction | DefendAction | FleeAction | SkillAction | ItemAction;

export interface AttemptResult {
  ok: boolean;
  message: string;
}
