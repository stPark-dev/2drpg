import type { WorldState } from './WorldState';
import type { EventCommand, EventScript } from './EventScript';
import type { DialogueScript } from '../dialogue/DialogueScript';
import type { Facing } from '../render/SpriteAnimation';

/**
 * EventInterpreter가 외부 시스템에 요청하는 작업들.
 * EventScene(또는 테스트 하네스)이 이 인터페이스를 구현하여 제공.
 */
export interface EventHost {
  showDialogue(script: DialogueScript, onDone: () => void): void;
  setFade(alpha: number, color: number): void;
  setFacing(actorName: string, facing: Facing): void;
  requestBattle(troopId: string, canEscape: boolean): void;
  requestTransfer(
    mapId: string,
    x: number,
    y: number,
    facing: Facing | undefined,
    fade: boolean,
  ): void;
  playSfx(id: string): void;
  playBgm(id: string, fadeMs: number): void;
}

interface Frame {
  script: readonly EventCommand[];
  pc: number;
}

interface FadeTween {
  from: number;
  to: number;
  durationMs: number;
  elapsedMs: number;
  color: number;
}

/**
 * 이벤트 스크립트 실행기. 프레임 스택을 갖고 if/then/else 블록 중첩을 처리.
 * 비동기 명령(wait/fade/showDialogue)은 완료 전까지 tick을 반환만 하고 PC를 유지.
 */
export class EventInterpreter {
  private readonly stack: Frame[] = [];
  private readonly world: WorldState;
  private readonly host: EventHost;

  private waitMs = 0;
  private fade: FadeTween | null = null;
  private fadeStatic: { alpha: number; color: number } | null = null;
  private dialoguePending = false;
  private finished = false;

  constructor(script: EventScript, world: WorldState, host: EventHost) {
    this.world = world;
    this.host = host;
    this.stack.push({ script, pc: 0 });
  }

  isDone(): boolean {
    return this.finished;
  }

  tick(dtSec: number): void {
    if (this.finished) return;
    const dtMs = dtSec * 1000;

    // 1. wait 타이머 소화
    if (this.waitMs > 0) {
      this.waitMs -= dtMs;
      if (this.waitMs > 0) return;
      this.waitMs = 0;
    }

    // 2. fade tween 진행
    if (this.fade) {
      this.fade.elapsedMs += dtMs;
      const t = Math.min(1, this.fade.elapsedMs / this.fade.durationMs);
      const alpha = this.fade.from + (this.fade.to - this.fade.from) * t;
      this.host.setFade(alpha, this.fade.color);
      this.fadeStatic = { alpha, color: this.fade.color };
      if (t < 1) return;
      this.fade = null;
    }

    // 3. 대화창 대기 중이면 반환
    if (this.dialoguePending) return;

    // 4. 현재 프레임에서 명령들을 동기/비동기 구분하여 실행
    let guard = 1024;
    while (guard-- > 0) {
      const frame = this.top();
      if (!frame) {
        this.finished = true;
        return;
      }
      if (frame.pc >= frame.script.length) {
        this.stack.pop();
        continue;
      }
      const cmd = frame.script[frame.pc]!;
      frame.pc++;
      const blocked = this.execute(cmd);
      if (blocked) return; // 비동기 명령 — 다음 tick까지 대기
    }
  }

  /** @returns true = 이 명령은 비동기, 이번 tick 종료 */
  private execute(cmd: EventCommand): boolean {
    switch (cmd.type) {
      case 'showText': {
        const script: DialogueScript = {
          pages: [{ speaker: cmd.speaker, text: cmd.text }],
        };
        this.dialoguePending = true;
        this.host.showDialogue(script, () => {
          this.dialoguePending = false;
        });
        return true;
      }
      case 'showDialogue':
        this.dialoguePending = true;
        this.host.showDialogue(cmd.script, () => {
          this.dialoguePending = false;
        });
        return true;

      case 'wait':
        this.waitMs = cmd.ms;
        return true;

      case 'if':
        if (this.world.evaluate(cmd.cond)) {
          this.stack.push({ script: cmd.then, pc: 0 });
        } else if (cmd.else) {
          this.stack.push({ script: cmd.else, pc: 0 });
        }
        return false;

      case 'setFlag':
        this.world.setFlag(cmd.key, cmd.value ?? true);
        return false;
      case 'setVar':
        this.world.setVar(cmd.key, cmd.value);
        return false;
      case 'addVar':
        this.world.addVar(cmd.key, cmd.delta);
        return false;

      case 'fadeOut': {
        const color = cmd.color ?? 0x000000;
        const fromAlpha = this.fadeStatic?.alpha ?? 0;
        this.fade = { from: fromAlpha, to: 1, durationMs: cmd.ms, elapsedMs: 0, color };
        return true;
      }
      case 'fadeIn': {
        const color = this.fadeStatic?.color ?? 0x000000;
        const fromAlpha = this.fadeStatic?.alpha ?? 1;
        this.fade = { from: fromAlpha, to: 0, durationMs: cmd.ms, elapsedMs: 0, color };
        return true;
      }

      case 'setFacing':
        this.host.setFacing(cmd.actor, cmd.facing);
        return false;

      case 'playSfx':
        this.host.playSfx(cmd.id);
        return false;
      case 'playBgm':
        this.host.playBgm(cmd.id, cmd.fadeMs ?? 0);
        return false;

      case 'startBattle':
        this.host.requestBattle(cmd.troopId, cmd.canEscape ?? true);
        this.finished = true;
        return true;
      case 'transfer':
        this.host.requestTransfer(cmd.mapId, cmd.x, cmd.y, cmd.facing, cmd.fade ?? true);
        this.finished = true;
        return true;
    }
  }

  private top(): Frame | null {
    return this.stack[this.stack.length - 1] ?? null;
  }
}
