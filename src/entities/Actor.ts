import type { Renderer } from '../render/Renderer';
import {
  SpriteAnimation,
  type CharacterAnimationSet,
  type Facing,
} from '../render/SpriteAnimation';

export interface ActorConfig {
  textureId: string;
  /** 시트 내 프레임 한 칸의 크기(px). 1254×1254, 3×4 시트면 418×313. */
  frameW: number;
  frameH: number;
  /** 화면에 그릴 때의 대상 크기(px). 보통 타일 크기에 맞춰 작게. */
  drawW: number;
  drawH: number;
  /** 캐릭터 애니메이션 세트 (idle/walk × 4방향). */
  anims: CharacterAnimationSet;
  /** 시작 타일 좌표 및 방향. */
  tileX: number;
  tileY: number;
  facing?: Facing;
  /** 한 칸 이동에 걸리는 시간(ms). 기본 200. */
  moveDurationMs?: number;
  /** 타일 크기(px). 월드 좌표 계산용. */
  tileSize: number;
}

type MoveDelta = { dx: number; dy: number; facing: Facing };

/**
 * 4방향 그리드 락 액터. 한 번에 1타일씩 보간 이동.
 * update 시 moveIntent가 주어지면 통과 가능 여부를 검사하고 이동을 시작한다.
 */
export abstract class Actor {
  protected readonly cfg: ActorConfig;
  protected readonly anim: SpriteAnimation;

  /** 타일 좌표(정수). 이동 중에도 "논리적 현재 타일" = 이동 도착지. */
  protected tileX: number;
  protected tileY: number;
  /** 시작 타일 (이동 중 보간용). 이동이 없으면 tileX/tileY와 같음. */
  private fromTileX: number;
  private fromTileY: number;
  private moving = false;
  private moveElapsedMs = 0;
  protected facing: Facing;
  protected walking = false;
  /** 이번 update에서 한 타일 이동을 완료했을 때의 도착 타일 (아니면 null). 외부에서 consume. */
  private justArrivedAt: { x: number; y: number } | null = null;

  constructor(cfg: ActorConfig) {
    this.cfg = cfg;
    this.tileX = cfg.tileX;
    this.tileY = cfg.tileY;
    this.fromTileX = cfg.tileX;
    this.fromTileY = cfg.tileY;
    this.facing = cfg.facing ?? 'down';
    this.anim = new SpriteAnimation(cfg.anims.idle[this.facing]);
  }

  getTile(): { x: number; y: number } {
    return { x: this.tileX, y: this.tileY };
  }

  getFacing(): Facing {
    return this.facing;
  }

  isMoving(): boolean {
    return this.moving;
  }

  /**
   * 월드 좌표(px)의 캐릭터 발 위치(= 타일 중앙 바닥). 렌더 시 앵커(0.5, 1.0) 기준.
   */
  getWorldFoot(): { x: number; y: number } {
    const ts = this.cfg.tileSize;
    let fx: number;
    let fy: number;
    if (this.moving) {
      const alpha = Math.min(1, this.moveElapsedMs / (this.cfg.moveDurationMs ?? 200));
      fx = (this.fromTileX + (this.tileX - this.fromTileX) * alpha) * ts + ts / 2;
      fy = (this.fromTileY + (this.tileY - this.fromTileY) * alpha) * ts + ts;
    } else {
      fx = this.tileX * ts + ts / 2;
      fy = this.tileY * ts + ts;
    }
    return { x: fx, y: fy };
  }

  /**
   * 현재 프레임이 들어있는 월드 AABB (렌더 박스 근사). 디버그 용.
   */
  getWorldBounds(): { x: number; y: number; w: number; h: number } {
    const foot = this.getWorldFoot();
    return {
      x: foot.x - this.cfg.drawW / 2,
      y: foot.y - this.cfg.drawH,
      w: this.cfg.drawW,
      h: this.cfg.drawH,
    };
  }

  /** 이번 update에서 새 타일에 도착했으면 그 좌표를 반환 (한 번 consume 후 null). */
  consumeJustArrived(): { x: number; y: number } | null {
    const v = this.justArrivedAt;
    this.justArrivedAt = null;
    return v;
  }

  /** 이동 취소 후 즉시 타일 이동 (세이브 복원/이벤트 순간이동용). */
  teleport(tx: number, ty: number): void {
    this.tileX = tx;
    this.tileY = ty;
    this.fromTileX = tx;
    this.fromTileY = ty;
    this.moving = false;
    this.moveElapsedMs = 0;
    this.walking = false;
    this.justArrivedAt = null;
  }

  /** facing 강제 설정 (이동 중에도 덮어씀). */
  setFacing(f: Facing): void {
    this.facing = f;
  }

  update(dtSec: number, isPassable: (tx: number, ty: number) => boolean): void {
    this.justArrivedAt = null;
    if (this.moving) {
      this.moveElapsedMs += dtSec * 1000;
      const dur = this.cfg.moveDurationMs ?? 200;
      if (this.moveElapsedMs >= dur) {
        this.moving = false;
        this.moveElapsedMs = 0;
        this.fromTileX = this.tileX;
        this.fromTileY = this.tileY;
        this.justArrivedAt = { x: this.tileX, y: this.tileY };
      }
    }

    if (!this.moving) {
      const intent = this.getMoveIntent();
      if (intent) {
        this.facing = intent.facing;
        const nx = this.tileX + intent.dx;
        const ny = this.tileY + intent.dy;
        if (isPassable(nx, ny)) {
          this.fromTileX = this.tileX;
          this.fromTileY = this.tileY;
          this.tileX = nx;
          this.tileY = ny;
          this.moving = true;
          this.moveElapsedMs = 0;
          this.walking = true;
        } else {
          // 벽에 막힘 — 방향만 전환, 걷기 애니는 중지
          this.walking = false;
        }
      } else {
        this.walking = false;
      }
    } else {
      this.walking = true;
    }

    // 애니메이션 스위칭
    const target = this.walking
      ? this.cfg.anims.walk[this.facing]
      : this.cfg.anims.idle[this.facing];
    this.anim.setClip(target, /* resetTime */ false);
    this.anim.update(dtSec);
  }

  /**
   * 이 update 사이클에서 이동할 방향. null이면 이동 없음.
   * Player/NPC가 각자 구현.
   */
  protected abstract getMoveIntent(): MoveDelta | null;

  render(renderer: Renderer): void {
    const foot = this.getWorldFoot();
    const f = this.anim.current();
    renderer.drawSprite(this.cfg.textureId, Math.round(foot.x), Math.round(foot.y), {
      srcX: f.srcX,
      srcY: f.srcY,
      srcW: f.srcW,
      srcH: f.srcH,
      destW: this.cfg.drawW,
      destH: this.cfg.drawH,
      anchorX: 0.5,
      anchorY: 1,
    });
  }
}

export type { MoveDelta };
