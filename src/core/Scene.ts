import type { Renderer } from '../render/Renderer';
import type { InputState } from '../input/InputManager';
import type { SceneManager } from './SceneManager';
import type { WorldState } from '../event/WorldState';

export interface SceneContext {
  readonly renderer: Renderer;
  readonly input: InputState;
  readonly scenes: SceneManager;
  readonly world: WorldState;
}

/**
 * 모든 Scene이 상속하는 기반 클래스.
 *
 * 렌더 사이클:
 *   - SceneManager가 beginFrame/endFrame을 호출 (한 번만).
 *   - Scene.render는 draw 호출만 한다. clearColor는 하단 scene의 getClearColor()로 지정.
 * 업데이트 사이클:
 *   - 스택의 topmost scene만 update를 받는다 (하단은 freeze).
 *   - 렌더는 bottom-up으로 전체 stack이 그려진다 (overlay용).
 */
export abstract class Scene {
  abstract onEnter(ctx: SceneContext): void | Promise<void>;
  abstract onExit(): void;
  abstract update(dt: number, ctx: SceneContext): void;
  abstract render(ctx: SceneContext): void;

  onPause(): void {}
  onResume(): void {}

  /** 이 scene이 스택의 가장 아래일 때 사용할 배경 색. undefined면 Renderer 기본값 유지. */
  getClearColor(): number | undefined {
    return undefined;
  }

  /** true를 반환하면 자기보다 아래 있는 scene들은 렌더되지 않음 (불투명 overlay). 기본 false. */
  isOpaque(): boolean {
    return false;
  }
}
