import { Scene, type SceneContext } from '../core/Scene';
import { DialogueRunner } from '../dialogue/DialogueRunner';
import { renderDialogueBox } from '../dialogue/DialogueBox';
import type { DialogueScript } from '../dialogue/DialogueScript';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';
import { getTextSpeedMs } from '../config/Config';

/**
 * 대화를 전담하는 overlay Scene. SceneManager 스택의 top에 얹혀서
 *   - FieldScene의 render는 아래에서 계속 그려짐 (배경 유지)
 *   - update/input은 이 scene만 받음 → 필드 freeze
 *
 * 끝나면 스스로 pop.
 */
export interface DialogueSceneOpts {
  script: DialogueScript;
  /** 대화 종료 시 호출. */
  onEnd?: () => void;
  charsPerSecond?: number;
}

export class DialogueScene extends Scene {
  private readonly runner: DialogueRunner;
  private readonly onEnd?: () => void;
  private tMs = 0;

  constructor(opts: DialogueSceneOpts) {
    super();
    // 명시 옵션 > 전역 config(textSpeed)
    const cps = opts.charsPerSecond ?? 1000 / getTextSpeedMs();
    this.runner = new DialogueRunner(opts.script, { charsPerSecond: cps });
    this.onEnd = opts.onEnd;
  }

  onEnter(): void {}
  onExit(): void {
    this.onEnd?.();
  }

  update(dtSec: number, ctx: SceneContext): void {
    this.tMs += dtSec * 1000;
    this.runner.update(dtSec);

    const input = ctx.input;
    if (this.runner.isChoosing()) {
      if (input.wasPressed('up')) this.runner.moveChoiceCursor(-1);
      if (input.wasPressed('down')) this.runner.moveChoiceCursor(1);
    }
    if (input.wasPressed('confirm')) this.runner.advance();
    if (input.wasPressed('cancel')) this.runner.cancel();

    if (this.runner.isDone()) {
      ctx.scenes.pop();
    }
  }

  render(ctx: SceneContext): void {
    renderDialogueBox(ctx.renderer, this.runner, BASE_WIDTH, BASE_HEIGHT, this.tMs);
  }
}
