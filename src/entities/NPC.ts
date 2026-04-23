import { Actor, type ActorConfig, type MoveDelta } from './Actor';
import type { Facing } from '../render/SpriteAnimation';

export type NPCBehavior =
  | { kind: 'stationary' }
  | { kind: 'random'; intervalMs: number; chance: number };

export interface NPCConfig extends ActorConfig {
  behavior?: NPCBehavior;
  seed?: number;
}

/**
 * 간단한 NPC. Phase 3에서 대화 상호작용이 붙을 예정.
 * 현재는 stationary(정지) 또는 random 산책만.
 */
export class NPC extends Actor {
  private readonly behavior: NPCBehavior;
  private elapsedMs = 0;
  private rngState: number;

  constructor(cfg: NPCConfig) {
    super(cfg);
    this.behavior = cfg.behavior ?? { kind: 'stationary' };
    this.rngState = (cfg.seed ?? 1) >>> 0 || 1;
  }

  protected getMoveIntent(): MoveDelta | null {
    if (this.behavior.kind === 'stationary') return null;

    // random: intervalMs마다 chance 확률로 한 칸 이동
    this.elapsedMs += 16; // update 주기(대략)를 모르므로 근사. 정밀도는 중요하지 않음.
    if (this.elapsedMs < this.behavior.intervalMs) return null;
    this.elapsedMs = 0;
    if (this.nextRandom() > this.behavior.chance) return null;

    const dirs: Facing[] = ['down', 'left', 'right', 'up'];
    const d = dirs[Math.floor(this.nextRandom() * dirs.length)]!;
    const deltas: Record<Facing, [number, number]> = {
      down: [0, 1],
      up: [0, -1],
      left: [-1, 0],
      right: [1, 0],
    };
    const [dx, dy] = deltas[d];
    return { dx, dy, facing: d };
  }

  /** 결정적 XorShift32. 시드 기반이라 동일 입력에서 동일 결과. */
  private nextRandom(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return (x >>> 0) / 0xffffffff;
  }
}
