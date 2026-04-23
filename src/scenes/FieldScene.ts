import { Scene, type SceneContext } from '../core/Scene';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';
import { Camera } from '../render/Camera';
import { buildCharacterAnimations, type Facing } from '../render/SpriteAnimation';
import type { Renderer } from '../render/Renderer';
import { CollisionGrid } from '../world/CollisionGrid';
import { TileMapLoader } from '../world/TileMapLoader';
import { pixelHeight, pixelWidth, type TileLayer, type TileMap } from '../world/TileMap';
import { sampleMapJson, sampleMapTileOverrides } from '../data/maps/sample';
import { Player } from '../entities/Player';
import { NPC } from '../entities/NPC';
import type { Actor } from '../entities/Actor';

/** slice-sprite가 생성하는 manifest.json 형태 (필요한 필드만). */
interface SpriteManifest {
  image: string;
  frameWidth: number;
  frameHeight: number;
  cols: number;
  rows: number;
  rowLabels?: string[] | null;
}

async function loadSpriteManifest(url: string): Promise<SpriteManifest> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`manifest 로드 실패: ${url} (${res.status})`);
  return (await res.json()) as SpriteManifest;
}

// 화면에 그릴 캐릭터 높이 (px). 프레임 aspect 유지하여 폭 자동 계산.
const DRAW_HEIGHT = 110;

function asFacing(v: unknown): Facing | undefined {
  return v === 'down' || v === 'up' || v === 'left' || v === 'right' ? v : undefined;
}

/**
 * Phase 2 데모 Scene.
 * - 샘플 타일맵 로드 → 뷰포트 컬링 렌더링
 * - 플레이어(man): 4방향 그리드 락 이동, 벽 충돌
 * - NPC(woman): 정지 상태로 배치
 * - 카메라: 플레이어 추적, 맵 경계 clamp
 */
export class FieldScene extends Scene {
  private map!: TileMap;
  private grid!: CollisionGrid;
  private camera!: Camera;
  private player!: Player;
  private readonly npcs: NPC[] = [];

  async onEnter(ctx: SceneContext): Promise<void> {
    const { renderer, input } = ctx;

    // 전처리된 normalized sheet + manifest 로드 (캐릭터별로 frame 크기 다름)
    const [manManifest, womanManifest] = await Promise.all([
      loadSpriteManifest('/assets/sprites/man/manifest.json'),
      loadSpriteManifest('/assets/sprites/woman/manifest.json'),
      renderer.loadTexture('man', '/assets/sprites/man/sheet.png'),
      renderer.loadTexture('woman', '/assets/sprites/woman/sheet.png'),
    ]);

    this.map = TileMapLoader.parse(sampleMapJson, sampleMapTileOverrides);
    this.grid = new CollisionGrid(this.map);
    this.camera = new Camera(BASE_WIDTH, BASE_HEIGHT);
    this.camera.setBounds(0, 0, pixelWidth(this.map), pixelHeight(this.map));

    const manAnims = buildCharacterAnimations(manManifest.frameWidth, manManifest.frameHeight);
    const womanAnims = buildCharacterAnimations(womanManifest.frameWidth, womanManifest.frameHeight);

    // aspect 유지하며 목표 높이 기준 draw 크기 계산
    const drawOf = (m: SpriteManifest): { drawW: number; drawH: number } => ({
      drawH: DRAW_HEIGHT,
      drawW: Math.round((m.frameWidth / m.frameHeight) * DRAW_HEIGHT),
    });
    const manDraw = drawOf(manManifest);
    const womanDraw = drawOf(womanManifest);

    const spawn = this.map.objects.find(
      (o) => o.type === 'spawn' && o.name === 'player_spawn',
    );
    if (!spawn) throw new Error('player_spawn 객체가 맵에 없습니다');

    const spawnTX = Math.floor(spawn.x / this.map.tileWidth);
    const spawnTY = Math.floor(spawn.y / this.map.tileHeight);

    this.player = new Player({
      textureId: 'man',
      frameW: manManifest.frameWidth,
      frameH: manManifest.frameHeight,
      drawW: manDraw.drawW,
      drawH: manDraw.drawH,
      anims: manAnims,
      tileX: spawnTX,
      tileY: spawnTY,
      facing: asFacing(spawn.properties['facing']) ?? 'down',
      tileSize: this.map.tileWidth,
      input,
    });

    for (const obj of this.map.objects) {
      if (obj.type !== 'npc') continue;
      const spriteId = obj.properties['sprite'] === 'man' ? 'man' : 'woman';
      const m = spriteId === 'man' ? manManifest : womanManifest;
      const anims = spriteId === 'man' ? manAnims : womanAnims;
      const d = spriteId === 'man' ? manDraw : womanDraw;
      const tx = Math.floor(obj.x / this.map.tileWidth);
      const ty = Math.floor(obj.y / this.map.tileHeight);
      this.npcs.push(
        new NPC({
          textureId: spriteId,
          frameW: m.frameWidth,
          frameH: m.frameHeight,
          drawW: d.drawW,
          drawH: d.drawH,
          anims,
          tileX: tx,
          tileY: ty,
          facing: asFacing(obj.properties['facing']) ?? 'down',
          tileSize: this.map.tileWidth,
          behavior: { kind: 'stationary' },
        }),
      );
    }
  }

  onExit(): void {}

  update(dtSec: number, _ctx: SceneContext): void {
    this.player.update(dtSec, this.grid);
    for (const npc of this.npcs) npc.update(dtSec, this.grid);

    const foot = this.player.getWorldFoot();
    this.camera.centerOn(foot.x, foot.y);
  }

  render(ctx: SceneContext): void {
    const { renderer, input } = ctx;
    renderer.beginFrame(0x101018);
    renderer.setCamera(this.camera.x, this.camera.y);

    for (const layer of this.map.layers) {
      if (!layer.visible) continue;
      this.renderTileLayer(renderer, layer);
    }

    // y-기반 깊이 정렬 — 뒤에 있는 캐릭터를 먼저 그려서 앞사람이 위에 오도록
    const actors: Actor[] = [this.player, ...this.npcs];
    actors.sort((a, b) => a.getWorldFoot().y - b.getWorldFoot().y);
    for (const a of actors) a.render(renderer);

    // UI 오버레이 (카메라 영향 없음)
    renderer.drawText('Phase 2 · 타일맵 & 4방향 이동', 12, 12, { color: 0xffffff, size: 20 });

    const tile = this.player.getTile();
    const parts: Array<[string, boolean]> = [
      ['↑', input.isDown('up')],
      ['←', input.isDown('left')],
      ['↓', input.isDown('down')],
      ['→', input.isDown('right')],
    ];
    const keys = parts.map(([l, on]) => (on ? `[${l}]` : ` ${l} `)).join('');
    renderer.drawText(
      `tile ${tile.x},${tile.y}  face ${this.player.getFacing()}  ${keys}`,
      12,
      BASE_HEIGHT - 28,
      { color: 0xffff88, size: 16 },
    );

    if (input.isComposing()) {
      renderer.drawText(
        '⚠ IME 조합 중 — 한/영 키로 영문 모드로 전환하세요',
        12,
        BASE_HEIGHT - 52,
        { color: 0xff8855, size: 14 },
      );
    }

    renderer.endFrame();
  }

  private renderTileLayer(renderer: Renderer, layer: TileLayer): void {
    const tw = this.map.tileWidth;
    const th = this.map.tileHeight;

    // 뷰포트 컬링
    const minTX = Math.max(0, Math.floor(this.camera.x / tw));
    const minTY = Math.max(0, Math.floor(this.camera.y / th));
    const maxTX = Math.min(
      layer.width - 1,
      Math.ceil((this.camera.x + this.camera.viewWidth) / tw),
    );
    const maxTY = Math.min(
      layer.height - 1,
      Math.ceil((this.camera.y + this.camera.viewHeight) / th),
    );

    for (let ty = minTY; ty <= maxTY; ty++) {
      for (let tx = minTX; tx <= maxTX; tx++) {
        const gid = layer.data[ty * layer.width + tx]!;
        if (gid === 0) continue;
        const def = this.map.tiles.get(gid);
        if (!def) continue;
        renderer.drawRect(tx * tw, ty * th, tw, th, def.color, {
          alpha: layer.opacity,
        });
      }
    }
  }
}
