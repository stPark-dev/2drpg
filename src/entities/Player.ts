import type { InputState } from '../input/InputManager';
import { Actor, type ActorConfig, type MoveDelta } from './Actor';

export interface PlayerConfig extends ActorConfig {
  input: InputState;
}

/**
 * 키보드로 조종하는 Actor. 이동이 끝난 순간에만 새로운 방향 입력을 수집.
 * (이동 중에도 facing은 바꿀 수 있지만 그리드 이동은 원자적)
 */
export class Player extends Actor {
  private readonly input: InputState;

  constructor(cfg: PlayerConfig) {
    super(cfg);
    this.input = cfg.input;
  }

  protected getMoveIntent(): MoveDelta | null {
    const i = this.input;
    // 우선순위: 마지막으로 누른 키가 아니라 수직/수평 중 둘 다 눌렸으면
    // 현재 facing과 다른 축을 우선 (자연스러운 코너링). 단순화를 위해 수평 > 수직.
    if (i.isDown('left')) return { dx: -1, dy: 0, facing: 'left' };
    if (i.isDown('right')) return { dx: 1, dy: 0, facing: 'right' };
    if (i.isDown('up')) return { dx: 0, dy: -1, facing: 'up' };
    if (i.isDown('down')) return { dx: 0, dy: 1, facing: 'down' };
    return null;
  }
}
