import type { Renderer } from '../render/Renderer';
import type { InputState } from '../input/InputManager';
import type { WorldState } from '../event/WorldState';
import { Scene, type SceneContext } from './Scene';

/**
 * Scene 스택 관리자. 동작 규칙:
 *  - update는 topmost scene에만 호출 (하단 scenes freeze).
 *  - render는 스택 bottom-up 순으로 전체 호출 (하단 scene이 배경, 상단이 overlay).
 *  - beginFrame은 bottom scene의 getClearColor를 사용하여 한 번만 호출.
 */
export class SceneManager {
  private readonly stack: Scene[] = [];
  private readonly ctx: SceneContext;

  constructor(renderer: Renderer, input: InputState, world: WorldState) {
    this.ctx = {
      renderer,
      input,
      scenes: this,
      world,
    };
  }

  get current(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  get depth(): number {
    return this.stack.length;
  }

  async push(scene: Scene): Promise<void> {
    this.current?.onPause();
    this.stack.push(scene);
    await scene.onEnter(this.ctx);
  }

  async replace(scene: Scene): Promise<void> {
    const prev = this.stack.pop();
    prev?.onExit();
    this.stack.push(scene);
    await scene.onEnter(this.ctx);
  }

  pop(): void {
    const prev = this.stack.pop();
    prev?.onExit();
    this.current?.onResume();
  }

  update(dt: number): void {
    this.current?.update(dt, this.ctx);
  }

  render(): void {
    if (this.stack.length === 0) return;
    // 맨 위부터 opaque scene을 찾아 그 지점부터만 렌더
    let startIdx = 0;
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (this.stack[i]!.isOpaque()) {
        startIdx = i;
        break;
      }
    }
    const bottomVisible = this.stack[startIdx]!;
    const clearColor = bottomVisible.getClearColor();
    this.ctx.renderer.beginFrame(clearColor);
    for (let i = startIdx; i < this.stack.length; i++) {
      this.stack[i]!.render(this.ctx);
    }
    this.ctx.renderer.endFrame();
  }
}
