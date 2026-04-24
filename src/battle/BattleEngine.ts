import { EventBus } from '../core/EventBus';
import type { Action, TargetScope } from './Action';
import {
  type Combatant,
  createCombatant,
  hasStatus,
  isAlive,
  removeStatus,
  type CombatantTemplate,
} from './Combatant';
import { ATB_MAX, ATB_SPEED_FACTOR } from './Stats';
import { physicalDamage, XorShift32, fleeChance, type RNG } from './DamageFormula';
import { chooseEnemyAction } from './AI';

/**
 * BattleEngine의 상태.
 *   charging : ATB 게이지들이 진행, 누군가 full이면 queued에 push.
 *   awaiting : 플레이어 조작 대기 (ActorSelect + Command + Target 모두 여기서 흐름 관리는 Scene 담당).
 *   executing: 액션 수행 중 (데미지 산출, 로그 발행, 애니메이션 대기).
 *   victory / defeat / fled : 종료 상태.
 */
export type BattlePhase =
  | 'charging'
  | 'awaiting-player'
  | 'executing'
  | 'victory'
  | 'defeat'
  | 'fled';

export type BattleEvents = {
  log: string;
  damage: { target: Combatant; damage: number; critical: boolean };
  actionStarted: { actor: Combatant; action: Action };
  actionEnded: { actor: Combatant };
  phaseChanged: BattlePhase;
  combatantDefeated: Combatant;
};

export interface BattleStartConfig {
  party: CombatantTemplate[];
  enemies: CombatantTemplate[];
  seed?: number;
  /** 선제: 'normal' | 'preemptive'(파티 full) | 'ambush'(적 full) */
  initiative?: 'normal' | 'preemptive' | 'ambush';
}

export interface BattleResult {
  outcome: 'victory' | 'defeat' | 'fled';
  expGained: number;
  goldGained: number;
}

/**
 * 전투 로직 엔진. 렌더/입력과 분리되어 순수 상태 관리만.
 * 씬은 update를 호출하고 phase/이벤트를 구독해 UI에 반영한다.
 */
export class BattleEngine {
  readonly party: Combatant[];
  readonly enemies: Combatant[];
  readonly bus = new EventBus<BattleEvents>();
  readonly rng: RNG;

  private phase: BattlePhase = 'charging';
  private pendingPlayer: Combatant | null = null;
  private currentAction: Action | null = null;
  private executionTimerMs = 0;
  private readonly executionDurationMs = 500;
  private result: BattleResult = { outcome: 'victory', expGained: 0, goldGained: 0 };

  constructor(cfg: BattleStartConfig) {
    this.party = cfg.party.map((t, i) => createCombatant(t, 'party', i));
    this.enemies = cfg.enemies.map((t, i) => createCombatant(t, 'enemy', i));
    this.rng = new XorShift32(cfg.seed ?? Date.now() & 0xffffffff);
    if (cfg.initiative === 'preemptive') {
      for (const p of this.party) p.atbGauge = ATB_MAX;
    } else if (cfg.initiative === 'ambush') {
      for (const e of this.enemies) e.atbGauge = ATB_MAX;
    }
  }

  getPhase(): BattlePhase {
    return this.phase;
  }

  getPendingPlayer(): Combatant | null {
    return this.pendingPlayer;
  }

  getResult(): BattleResult {
    return this.result;
  }

  update(dtSec: number): void {
    if (this.phase === 'victory' || this.phase === 'defeat' || this.phase === 'fled') return;

    if (this.phase === 'charging') {
      this.tickAtb(dtSec);
      this.pickNextReady();
    } else if (this.phase === 'executing') {
      this.executionTimerMs += dtSec * 1000;
      if (this.executionTimerMs >= this.executionDurationMs) {
        this.finishAction();
      }
    }
    // awaiting-player: 게이지 정지, 외부에서 submitPlayerAction 호출 기다림
  }

  /** Scene이 플레이어 action 확정 시 호출. 현재 pendingPlayer에 한정. */
  submitPlayerAction(action: Action): boolean {
    if (this.phase !== 'awaiting-player') return false;
    if (!this.pendingPlayer || action.actorId !== this.pendingPlayer.id) return false;
    this.beginAction(action);
    return true;
  }

  getLivingParty(): Combatant[] {
    return this.party.filter(isAlive);
  }
  getLivingEnemies(): Combatant[] {
    return this.enemies.filter(isAlive);
  }

  // ---------------------------------------------------------------------------
  // 내부
  // ---------------------------------------------------------------------------

  private setPhase(p: BattlePhase): void {
    if (this.phase === p) return;
    this.phase = p;
    this.bus.emit('phaseChanged', p);
  }

  private tickAtb(dtSec: number): void {
    const all = [...this.party, ...this.enemies];
    for (const c of all) {
      if (!isAlive(c)) continue;
      c.atbGauge = Math.min(ATB_MAX, c.atbGauge + c.stats.spd * ATB_SPEED_FACTOR * dtSec);
    }
  }

  private pickNextReady(): void {
    // 파티 우선 (같은 tick에 양쪽 full이면 플레이어가 먼저)
    for (const p of this.party) {
      if (isAlive(p) && p.atbGauge >= ATB_MAX) {
        this.pendingPlayer = p;
        this.setPhase('awaiting-player');
        return;
      }
    }
    for (const e of this.enemies) {
      if (isAlive(e) && e.atbGauge >= ATB_MAX) {
        const action = chooseEnemyAction(e, this.party, this.rng);
        this.beginAction(action);
        return;
      }
    }
  }

  private beginAction(action: Action): void {
    this.currentAction = action;
    this.executionTimerMs = 0;
    const actor = this.findCombatant(action.actorId);
    if (!actor) return;

    // defending 해제 (자기 차례가 오면 방어 효과 소멸)
    removeStatus(actor, 'defending');

    this.setPhase('executing');
    this.bus.emit('actionStarted', { actor, action });

    switch (action.kind) {
      case 'attack':
        this.resolveAttack(actor, action.target);
        break;
      case 'defend':
        actor.statuses.push({ kind: 'defending' });
        this.bus.emit('log', `${actor.tpl.name}은(는) 방어 자세!`);
        break;
      case 'flee':
        this.tryFlee(actor);
        break;
      case 'skill':
      case 'item':
        this.bus.emit('log', `(${action.kind}은(는) 아직 구현되지 않음)`);
        break;
    }
    actor.atbGauge = 0;
  }

  private resolveAttack(actor: Combatant, target: TargetScope): void {
    const targetEntity = this.resolveTarget(actor, target);
    if (!targetEntity) {
      this.bus.emit('log', `${actor.tpl.name}의 공격이 빗나갔다.`);
      return;
    }
    const result = physicalDamage(actor, targetEntity, this.rng);
    targetEntity.stats.hp = Math.max(0, targetEntity.stats.hp - result.damage);
    this.bus.emit('damage', { target: targetEntity, damage: result.damage, critical: result.critical });
    const critTxt = result.critical ? '크리티컬! ' : '';
    this.bus.emit(
      'log',
      `${critTxt}${actor.tpl.name}이(가) ${targetEntity.tpl.name}에게 ${result.damage} 피해!`,
    );
    if (targetEntity.stats.hp <= 0 && !targetEntity.dead) {
      targetEntity.dead = true;
      this.bus.emit('log', `${targetEntity.tpl.name}을(를) 쓰러뜨렸다!`);
      this.bus.emit('combatantDefeated', targetEntity);
    }
  }

  private tryFlee(actor: Combatant): void {
    if (actor.side === 'enemy') {
      this.bus.emit('log', `${actor.tpl.name}이(가) 도망치려 했다!`);
      return;
    }
    const chance = fleeChance(this.party, this.enemies);
    if (this.rng.next() < chance) {
      this.bus.emit('log', '도망쳤다!');
      // executing 끝난 뒤 phase 설정은 finishAction에서
      this.result = { outcome: 'fled', expGained: 0, goldGained: 0 };
      this._fleeSuccess = true;
    } else {
      this.bus.emit('log', '하지만 도망칠 수 없었다!');
    }
  }
  private _fleeSuccess = false;

  private resolveTarget(_actor: Combatant, target: TargetScope): Combatant | null {
    switch (target.scope) {
      case 'single-enemy': {
        const e = this.enemies[target.enemyIdx];
        return e && isAlive(e) ? e : this.getLivingEnemies()[0] ?? null;
      }
      case 'single-ally': {
        const a = this.party[target.allyIdx];
        return a && isAlive(a) ? a : this.getLivingParty()[0] ?? null;
      }
      case 'self':
        return _actor;
      case 'all-enemies':
      case 'all-allies':
        // Phase 5b AOE 시 확장
        return null;
    }
  }

  private findCombatant(id: string): Combatant | null {
    for (const c of [...this.party, ...this.enemies]) {
      if (c.id === id) return c;
    }
    return null;
  }

  private finishAction(): void {
    const actor = this.currentAction ? this.findCombatant(this.currentAction.actorId) : null;
    if (actor) this.bus.emit('actionEnded', { actor });
    this.currentAction = null;
    this.executionTimerMs = 0;
    this.pendingPlayer = null;

    if (this._fleeSuccess) {
      this._fleeSuccess = false;
      this.setPhase('fled');
      return;
    }

    // 승리/패배 체크
    if (this.getLivingEnemies().length === 0) {
      const expGained = this.enemies.reduce((a, e) => a + (e.tpl.expReward ?? 0), 0);
      const goldGained = this.enemies.reduce((a, e) => a + (e.tpl.goldReward ?? 0), 0);
      this.result = { outcome: 'victory', expGained, goldGained };
      this.setPhase('victory');
      return;
    }
    if (this.getLivingParty().length === 0) {
      this.result = { outcome: 'defeat', expGained: 0, goldGained: 0 };
      this.setPhase('defeat');
      return;
    }

    this.setPhase('charging');
  }
}

export { hasStatus };
