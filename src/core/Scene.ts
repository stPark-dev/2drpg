import type { Renderer } from '../render/Renderer';
import type { InputState } from '../input/InputManager';

export interface SceneContext {
  readonly renderer: Renderer;
  readonly input: InputState;
}

/**
 * 모든 Scene이 상속하는 기반 클래스. 업데이트와 렌더는 분리되어 있고,
 * 다른 Scene이 스택에 push되면 onPause/onResume이 호출된다.
 */
export abstract class Scene {
  abstract onEnter(ctx: SceneContext): void | Promise<void>;
  abstract onExit(): void;
  abstract update(dt: number, ctx: SceneContext): void;
  abstract render(ctx: SceneContext): void;

  onPause(): void {}
  onResume(): void {}
}
