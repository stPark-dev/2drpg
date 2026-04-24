import { Scene, type SceneContext } from '../core/Scene';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';
import { Camera } from '../render/Camera';
import { buildCharacterAnimations, type Facing } from '../render/SpriteAnimation';
import type { Renderer } from '../render/Renderer';
import { CollisionGrid } from '../world/CollisionGrid';
import { TileMapLoader } from '../world/TileMapLoader';
import { pixelHeight, pixelWidth, type TileLayer, type TileMap } from '../world/TileMap';
import {
  TERRAIN_TILESET_ID,
  TERRAIN_TILESET_URL,
  sampleMapJson,
  sampleMapTileOverrides,
  sampleNpcEvents,
  sampleTriggers,
  type TriggerData,
} from '../data/maps/sample';
import { Player } from '../entities/Player';
import { NPC } from '../entities/NPC';
import type { Actor } from '../entities/Actor';
import { EventScene } from './EventScene';
import { BattleScene } from './BattleScene';
import { troops } from '../data/troops';
import type { BattleResult } from '../battle/BattleEngine';
import { MenuScene } from './MenuScene';
import {
  applyBattleResult,
  applyCurrentStats,
  createDefaultParty,
  partyToTemplates,
  restoreParty,
  type PartyState,
} from '../party/Party';
import { SaveService, type SaveFile, type SaveLocation } from '../save/SaveService';

/** sample 맵의 식별자 (Phase 6 세이브 포맷). */
const SAMPLE_MAP_ID = 'sample';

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

const DRAW_HEIGHT = 110;

const FACING_DELTA: Record<Facing, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

function asFacing(v: unknown): Facing | undefined {
  return v === 'down' || v === 'up' || v === 'left' || v === 'right' ? v : undefined;
}

/**
 * Phase 4 데모 Scene.
 * - 타일맵/카메라 (Phase 2)
 * - 그리드 이동 + Actor-Actor 충돌 (Phase 3)
 * - NPC onInteract / 트리거 onEnter / 트리거 onInteract → EventScene push (Phase 4)
 */
export class FieldScene extends Scene {
  private map!: TileMap;
  private grid!: CollisionGrid;
  private camera!: Camera;
  private player!: Player;
  private readonly npcs: NPC[] = [];
  private triggers: TriggerData[] = [];
  private pendingNpc: NPC | null = null;
  private initialLoadDone = false;
  private pendingBattle: { troopId: string; canEscape: boolean } | null = null;
  private lastBattleResult: BattleResult | null = null;
  /** 파티 런타임 상태. 전투·세이브의 권위 소스. */
  private party: PartyState = createDefaultParty();
  /** 메뉴에서 불러오기 → 이 슬롯을 onResume에서 적용. */
  private pendingLoadSlot: number | null = null;

  getClearColor(): number {
    return 0x101018;
  }

  async onEnter(ctx: SceneContext): Promise<void> {
    this.sceneCtx = ctx;
    const { renderer, input } = ctx;

    const [manManifest, womanManifest] = await Promise.all([
      loadSpriteManifest('/assets/sprites/man/manifest.json'),
      loadSpriteManifest('/assets/sprites/woman/manifest.json'),
      renderer.loadTexture('man', '/assets/sprites/man/sheet.png'),
      renderer.loadTexture('woman', '/assets/sprites/woman/sheet.png'),
      renderer.loadTexture(TERRAIN_TILESET_ID, TERRAIN_TILESET_URL, { scaleMode: 'nearest' }),
    ]);

    this.map = TileMapLoader.parse(sampleMapJson, sampleMapTileOverrides);
    this.grid = new CollisionGrid(this.map);
    this.camera = new Camera(BASE_WIDTH, BASE_HEIGHT);
    this.camera.setBounds(0, 0, pixelWidth(this.map), pixelHeight(this.map));
    this.triggers = sampleTriggers.map((t) => ({ ...t }));

    const manAnims = buildCharacterAnimations(manManifest.frameWidth, manManifest.frameHeight);
    const womanAnims = buildCharacterAnimations(womanManifest.frameWidth, womanManifest.frameHeight);

    const drawOf = (m: SpriteManifest): { drawW: number; drawH: number } => ({
      drawH: DRAW_HEIGHT,
      drawW: Math.round((m.frameWidth / m.frameHeight) * DRAW_HEIGHT),
    });
    const manDraw = drawOf(manManifest);
    const womanDraw = drawOf(womanManifest);

    const spawn = this.map.objects.find((o) => o.type === 'spawn' && o.name === 'player_spawn');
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
      const npcKey = obj.name;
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
          name:
            typeof obj.properties['displayName'] === 'string'
              ? (obj.properties['displayName'] as string)
              : npcKey,
          onInteract: sampleNpcEvents[npcKey],
        }),
      );
    }
  }

  onExit(): void {}

  onResume(): void {
    if (this.pendingNpc) {
      this.pendingNpc.releaseFacing();
      this.pendingNpc = null;
    }
    // 메뉴에서 '불러오기'가 선택된 경우
    if (this.pendingLoadSlot !== null) {
      const slot = this.pendingLoadSlot;
      this.pendingLoadSlot = null;
      const file = SaveService.load(slot);
      if (file) this.applySaveFile(file);
      return;
    }
    // EventScene이 startBattle을 요청했으면 여기서 BattleScene push
    if (this.pendingBattle) {
      const req = this.pendingBattle;
      this.pendingBattle = null;
      this.startBattle(req.troopId, req.canEscape);
      return;
    }
    // 전투 직후 복귀 → 결과 한 줄 로그
    if (this.lastBattleResult) {
      const r = this.lastBattleResult;
      console.info(`[battle] outcome=${r.outcome} exp=${r.expGained} gold=${r.goldGained}`);
      this.lastBattleResult = null;
    }
  }

  private applySaveFile(file: SaveFile): void {
    this.party = restoreParty(file.party);
    // WorldState 복원
    this.sceneCtx?.world.restore(file.world);
    // 위치 복원 (현재는 sample 맵만 지원)
    if (file.location.mapId === SAMPLE_MAP_ID) {
      this.player.teleport(file.location.tileX, file.location.tileY);
      this.player.setFacing(file.location.facing);
      const foot = this.player.getWorldFoot();
      this.camera.centerOn(foot.x, foot.y);
    } else {
      console.warn(`알 수 없는 맵 ID: ${file.location.mapId}`);
    }
  }

  private currentLocation = (): SaveLocation => {
    const t = this.player.getTile();
    return {
      mapId: SAMPLE_MAP_ID,
      tileX: t.x,
      tileY: t.y,
      facing: this.player.getFacing(),
    };
  };

  private openMenu(ctx: SceneContext): void {
    void ctx.scenes.push(
      new MenuScene({
        party: this.party,
        getLocation: this.currentLocation,
        onLoadRequested: (slot) => {
          this.pendingLoadSlot = slot;
        },
      }),
    );
  }

  update(dtSec: number, ctx: SceneContext): void {
    if (!this.initialLoadDone) {
      this.initialLoadDone = true;
      // Phase 4: onLoad 트리거는 현재 없음 (필요 시 여기서 첫 트리거 검사)
    }

    const actors: Actor[] = [this.player, ...this.npcs];
    const isPassableFor = (self: Actor) => (tx: number, ty: number): boolean => {
      if (!this.grid.isPassable(tx, ty)) return false;
      for (const a of actors) {
        if (a === self) continue;
        const t = a.getTile();
        if (t.x === tx && t.y === ty) return false;
      }
      return true;
    };

    this.player.update(dtSec, isPassableFor(this.player));
    for (const npc of this.npcs) npc.update(dtSec, isPassableFor(npc));

    const foot = this.player.getWorldFoot();
    this.camera.centerOn(foot.x, foot.y);

    // menu 키 → 일시정지 메뉴 (이동 중이 아닐 때만)
    if (!this.player.isMoving() && ctx.input.wasPressed('menu')) {
      this.openMenu(ctx);
      return;
    }

    // 플레이어가 이번 프레임에 한 타일 이동을 완료 → onEnter 트리거
    const arrived = this.player.consumeJustArrived();
    if (arrived) {
      const trig = this.findOnEnterTrigger(arrived.x, arrived.y);
      if (trig) {
        this.fireTrigger(ctx, trig);
        return;
      }
    }

    // confirm → onInteract 트리거
    if (!this.player.isMoving() && ctx.input.wasPressed('confirm')) {
      const target = this.findInteractTarget();
      if (target) {
        if (target.kind === 'npc') this.startNpcEvent(ctx, target.npc);
        else this.startTriggerEvent(ctx, target.trigger);
      }
    }
  }

  private findOnEnterTrigger(tx: number, ty: number): TriggerData | null {
    for (const t of this.triggers) {
      if (t.onEnter && t.tileX === tx && t.tileY === ty) return t;
    }
    return null;
  }

  private findInteractTarget():
    | { kind: 'npc'; npc: NPC }
    | { kind: 'trigger'; trigger: TriggerData }
    | null {
    const { x: px, y: py } = this.player.getTile();
    const [dx, dy] = FACING_DELTA[this.player.getFacing()];
    const tx = px + dx;
    const ty = py + dy;
    for (const npc of this.npcs) {
      const t = npc.getTile();
      if (t.x === tx && t.y === ty && npc.onInteract) return { kind: 'npc', npc };
    }
    for (const t of this.triggers) {
      if (t.onInteract && t.tileX === tx && t.tileY === ty) return { kind: 'trigger', trigger: t };
    }
    return null;
  }

  private startNpcEvent(ctx: SceneContext, npc: NPC): void {
    if (!npc.onInteract) return;
    const p = this.player.getTile();
    npc.faceTowardTile(p.x, p.y);
    this.pendingNpc = npc;
    this.pushEventScene(ctx, npc.onInteract);
  }

  private startTriggerEvent(ctx: SceneContext, trigger: TriggerData): void {
    if (!trigger.onInteract) return;
    this.pushEventScene(ctx, trigger.onInteract, trigger);
  }

  private fireTrigger(ctx: SceneContext, trigger: TriggerData): void {
    if (!trigger.onEnter) return;
    this.pushEventScene(ctx, trigger.onEnter, trigger);
  }

  private pushEventScene(
    ctx: SceneContext,
    script: TriggerData['onEnter'],
    firedTrigger?: TriggerData,
  ): void {
    if (!script) return;
    void ctx.scenes.push(
      new EventScene({
        script,
        setActorFacing: (name, facing) => {
          const a = this.npcs.find((n) => n.name === name);
          a?.setFacing(facing);
        },
        onRequestBattle: (troopId, canEscape) => {
          this.pendingBattle = { troopId, canEscape };
        },
        onEnd: () => {
          if (firedTrigger?.removeAfterFire) {
            this.triggers = this.triggers.filter((t) => t !== firedTrigger);
          }
        },
      }),
    );
  }

  private startBattle(troopId: string, _canEscape: boolean): void {
    const enemyTpls = troops[troopId];
    if (!enemyTpls) {
      console.warn(`[battle] 알 수 없는 troop: ${troopId}`);
      return;
    }
    const partyTpls = partyToTemplates(this.party);
    const battle = new BattleScene({
      config: { party: partyTpls, enemies: enemyTpls.map((t) => ({ ...t })) },
      onBattleStart: (partyCombatants) => {
        // 필드에서 이어받은 현재 HP/MP를 전투 시작 시점에 주입
        applyCurrentStats(this.party, partyCombatants);
      },
      onEnd: (result, partyCombatants) => {
        applyBattleResult(this.party, partyCombatants, {
          outcome: result.outcome,
          expGained: result.expGained,
          goldGained: result.goldGained,
        });
        this.lastBattleResult = result;
      },
    });
    void (this.sceneCtx?.scenes.push(battle));
  }

  private sceneCtx: SceneContext | null = null;

  render(ctx: SceneContext): void {
    const { renderer, input, world } = ctx;
    renderer.setCamera(this.camera.x, this.camera.y);

    for (const layer of this.map.layers) {
      if (!layer.visible) continue;
      this.renderTileLayer(renderer, layer);
    }

    // 트리거를 시각화 (onEnter = 옅은 노랑 발광, onInteract = 옅은 하늘)
    for (const t of this.triggers) {
      const tw = this.map.tileWidth;
      const th = this.map.tileHeight;
      if (t.onEnter) {
        renderer.drawRect(t.tileX * tw + 4, t.tileY * th + 4, tw - 8, th - 8, 0xffd24a, { alpha: 0.35 });
      }
    }

    const actors: Actor[] = [this.player, ...this.npcs];
    actors.sort((a, b) => a.getWorldFoot().y - b.getWorldFoot().y);
    for (const a of actors) a.render(renderer);

    renderer.drawText('Phase 4 · 이벤트 / 문·열쇠 데모', 12, 12, {
      color: 0xffffff,
      size: 20,
    });

    const tile = this.player.getTile();
    const parts: Array<[string, boolean]> = [
      ['↑', input.isDown('up')],
      ['←', input.isDown('left')],
      ['↓', input.isDown('down')],
      ['→', input.isDown('right')],
    ];
    const keys = parts.map(([l, on]) => (on ? `[${l}]` : ` ${l} `)).join('');
    const hasKey = world.getFlag('hasKey');
    const doorOpen = world.getFlag('doorOpen');
    renderer.drawText(
      `tile ${tile.x},${tile.y}  face ${this.player.getFacing()}  ${keys}   hasKey:${hasKey ? '✓' : '✗'}  doorOpen:${doorOpen ? '✓' : '✗'}   Z=상호작용`,
      12,
      BASE_HEIGHT - 28,
      { color: 0xffff88, size: 16 },
    );

    if (input.isComposing()) {
      renderer.drawText('⚠ IME 조합 중 — 한/영 키로 영문 모드', 12, BASE_HEIGHT - 52, {
        color: 0xff8855,
        size: 14,
      });
    }
  }

  private renderTileLayer(renderer: Renderer, layer: TileLayer): void {
    const tw = this.map.tileWidth;
    const th = this.map.tileHeight;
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
        // 항상 색 fill 먼저(타일 스프라이트의 투명 영역이 배경 색을 비추지 않도록)
        renderer.drawRect(tx * tw, ty * th, tw, th, def.color, {
          alpha: layer.opacity,
        });
        if (def.tilesetId && def.src && renderer.hasTexture(def.tilesetId)) {
          renderer.drawSprite(def.tilesetId, tx * tw, ty * th, {
            srcX: def.src.x,
            srcY: def.src.y,
            srcW: def.src.w,
            srcH: def.src.h,
            destW: tw,
            destH: th,
            alpha: layer.opacity,
          });
        }
      }
    }
  }
}
