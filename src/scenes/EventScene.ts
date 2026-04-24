import { Scene, type SceneContext } from '../core/Scene';
import { EventInterpreter, type EventHost } from '../event/EventInterpreter';
import type { EventScript } from '../event/EventScript';
import type { DialogueScript } from '../dialogue/DialogueScript';
import type { Facing } from '../render/SpriteAnimation';
import { DialogueScene } from './DialogueScene';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';

/**
 * EventInterpreter를 구동하는 overlay scene.
 * FieldScene은 스택 아래에 그대로 남아 렌더링 (페이드 오버레이 아래로 보임).
 *
 * EventScene은 대화 출력을 위해 DialogueScene을 한 번 더 스택에 push할 수 있으므로
 * 스택 구조는 [FieldScene, EventScene, DialogueScene?] 형태가 된다.
 */
export interface EventSceneOpts {
  script: EventScript;
  /** actor 이름 → 실제 Actor 해결. 이벤트의 setFacing 등에 쓰임. */
  setActorFacing?: (name: string, facing: Facing) => void;
  /** startBattle / transfer를 바깥에서 처리하고 싶을 때. 미지정 시 콘솔 로그. */
  onRequestBattle?: (troopId: string, canEscape: boolean) => void;
  onRequestTransfer?: (
    mapId: string,
    x: number,
    y: number,
    facing: Facing | undefined,
    fade: boolean,
  ) => void;
  onEnd?: () => void;
}

export class EventScene extends Scene {
  private interpreter!: EventInterpreter;
  private fadeAlpha = 0;
  private fadeColor = 0x000000;
  private readonly opts: EventSceneOpts;

  constructor(opts: EventSceneOpts) {
    super();
    this.opts = opts;
  }

  onEnter(ctx: SceneContext): void {
    const host: EventHost = {
      showDialogue: (script: DialogueScript, onDone: () => void) => {
        void ctx.scenes.push(
          new DialogueScene({
            script,
            onEnd: onDone,
          }),
        );
      },
      setFade: (alpha: number, color: number) => {
        this.fadeAlpha = alpha;
        this.fadeColor = color;
      },
      setFacing: (name: string, facing: Facing) => {
        this.opts.setActorFacing?.(name, facing);
      },
      requestBattle: (troopId: string, canEscape: boolean) => {
        // 실제 push는 EventScene pop 이후 FieldScene.onResume에서 처리 (동일 update 내 중첩 push/pop 회피)
        if (this.opts.onRequestBattle) this.opts.onRequestBattle(troopId, canEscape);
        else console.info(`[event] startBattle troop=${troopId} escape=${canEscape}`);
      },
      requestTransfer: (mapId, x, y, facing, fade) => {
        if (this.opts.onRequestTransfer) this.opts.onRequestTransfer(mapId, x, y, facing, fade);
        else console.info(`[event] transfer map=${mapId} to=(${x},${y}) facing=${facing} fade=${fade}`);
      },
      playSfx: (id: string) => console.info(`[event] playSfx ${id}`),
      playBgm: (id: string, fadeMs: number) => console.info(`[event] playBgm ${id} fade=${fadeMs}`),
    };
    this.interpreter = new EventInterpreter(this.opts.script, ctx.world, host);
  }

  onExit(): void {
    this.opts.onEnd?.();
  }

  update(dtSec: number, ctx: SceneContext): void {
    this.interpreter.tick(dtSec);
    if (this.interpreter.isDone()) {
      ctx.scenes.pop();
    }
  }

  render(ctx: SceneContext): void {
    if (this.fadeAlpha > 0) {
      ctx.renderer.drawRect(0, 0, BASE_WIDTH, BASE_HEIGHT, this.fadeColor, {
        alpha: this.fadeAlpha,
        layer: 'ui',
      });
    }
  }
}
