import { Actor, type ActorConfig, type MoveDelta } from './Actor';
import type { Facing } from '../render/SpriteAnimation';
import type { EventScript } from '../event/EventScript';

export type NPCBehavior =
  | { kind: 'stationary' }
  | { kind: 'random'; intervalMs: number; chance: number };

export interface NPCConfig extends ActorConfig {
  name?: string;
  behavior?: NPCBehavior;
  seed?: number;
  onInteract?: EventScript;
}

/**
 * NPC. onInteract 이벤트 스크립트를 들고 있으며, 대화 시작 시 플레이어를 바라본다.
 */
export class NPC extends Actor {
  readonly name: string;
  readonly onInteract: EventScript | null;
  private readonly behavior: NPCBehavior;
  private elapsedMs = 0;
  private rngState: number;
  private facingLock = false;
  private originalFacing: Facing;

  constructor(cfg: NPCConfig) {
    super(cfg);
    this.name = cfg.name ?? '';
    this.onInteract = cfg.onInteract ?? null;
    this.behavior = cfg.behavior ?? { kind: 'stationary' };
    this.rngState = (cfg.seed ?? 1) >>> 0 || 1;
    this.originalFacing = this.facing;
  }

  /** 외부에서 facing을 강제 설정 (이벤트의 setFacing 명령용). */
  setFacing(f: Facing): void {
    this.facing = f;
    this.originalFacing = f;
  }

  /** NPC가 다른 타일 쪽을 바라보게 만든다 (대화 시작 시 사용). */
  faceTowardTile(tx: number, ty: number): void {
    const dx = tx - this.tileX;
    const dy = ty - this.tileY;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.facing = dx > 0 ? 'right' : 'left';
    } else if (dy !== 0) {
      this.facing = dy > 0 ? 'down' : 'up';
    }
    this.facingLock = true;
  }

  /** 대화 끝난 뒤 원래 방향으로 복귀. */
  releaseFacing(): void {
    this.facingLock = false;
    this.facing = this.originalFacing;
  }

  isFacingLocked(): boolean {
    return this.facingLock;
  }

  protected getMoveIntent(): MoveDelta | null {
    if (this.facingLock) return null;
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
