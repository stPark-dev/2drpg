import { Scene, type SceneContext } from '../core/Scene';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';
import {
  BattleEngine,
  type BattleResult,
  type BattleStartConfig,
} from '../battle/BattleEngine';
import type { Combatant } from '../battle/Combatant';
import { ATB_MAX } from '../battle/Stats';
import type { Action } from '../battle/Action';
import { drawLabelWindow, drawWindow } from '../ui/Window';
import {
  buildCharacterAnimations,
  buildFlatLoopClip,
  type CharacterAnimationSet,
} from '../render/SpriteAnimation';
import { SpriteAnimation } from '../render/SpriteAnimation';

type CommandId = 'attack' | 'defend' | 'flee';
const COMMAND_LIST: Array<{ id: CommandId; label: string }> = [
  { id: 'attack', label: '공격' },
  { id: 'defend', label: '방어' },
  { id: 'flee', label: '도망' },
];

/**
 * 선택 단계:
 *  - idle             : 플레이어 입력 대기 중 아님 (엔진이 charging 또는 executing)
 *  - command          : 커맨드 선택 중
 *  - target-enemy     : 적 타깃 선택 중
 */
type SelectionState = 'idle' | 'command' | 'target-enemy';

interface FloatingNumber {
  x: number;
  y: number;
  text: string;
  color: number;
  ttlMs: number;
  vy: number;
}

const UI_FONT = 'Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';

/**
 * 크로노 트리거 감각의 간소화된 ATB 전투 화면.
 * - 상단: 적 배치 (placeholder 사각형 또는 텍스처)
 * - 하단 좌측: 파티 HP/MP/ATB 바
 * - 하단 우측: 커맨드 박스
 * - 중앙 상단: 로그 한 줄
 */
export interface BattleSceneOpts {
  config: BattleStartConfig;
  /** 전투 종료 시 호출. partyCombatants는 최종 HP/MP가 반영된 상태. */
  onEnd: (
    result: BattleResult,
    partyCombatants: readonly import('../battle/Combatant').Combatant[],
  ) => void;
  /** 전투 시작 직후(생성된 파티 Combatant 가 존재) 호출. 필드에서 현재 HP/MP를 덮어씌우는 용도. */
  onBattleStart?: (partyCombatants: readonly import('../battle/Combatant').Combatant[]) => void;
}

export class BattleScene extends Scene {
  private readonly engine: BattleEngine;
  private readonly onEnd: BattleSceneOpts['onEnd'];

  private selection: SelectionState = 'idle';
  private commandCursor = 0;
  private targetEnemyCursor = 0;

  private log = '전투 개시!';
  private logTimerMs = 0;

  private floats: FloatingNumber[] = [];
  private flashMap = new Map<string, number>(); // combatantId → ttlMs (hit flash)

  private closingTimerMs = 0;
  private ended = false;

  // 스프라이트 애니메이션
  private partyAnims = new Map<string, { anims: CharacterAnimationSet; anim: SpriteAnimation }>();
  private partyManifests = new Map<string, { frameW: number; frameH: number }>();
  private enemyAnims = new Map<string, { anim: SpriteAnimation; frameW: number; frameH: number }>();
  private loadedEnemyTextures = new Set<string>();

  private readonly onBattleStart?: BattleSceneOpts['onBattleStart'];

  constructor(opts: BattleSceneOpts) {
    super();
    this.engine = new BattleEngine(opts.config);
    this.onEnd = opts.onEnd;
    this.onBattleStart = opts.onBattleStart;
    this.onBattleStart?.(this.engine.party);
  }

  getClearColor(): number {
    return 0x0b0d18;
  }

  isOpaque(): boolean {
    return true;
  }

  async onEnter(ctx: SceneContext): Promise<void> {
    // 파티 캐릭터 애니메이션 준비 (manifest 로드)
    for (const p of this.engine.party) {
      const tex = p.tpl.textureId;
      if (!tex) continue;
      const manifestUrl = `/assets/sprites/${tex}/manifest.json`;
      try {
        const res = await fetch(manifestUrl);
        if (!res.ok) continue;
        const m = (await res.json()) as { frameWidth: number; frameHeight: number };
        const anims = buildCharacterAnimations(m.frameWidth, m.frameHeight);
        this.partyAnims.set(p.id, { anims, anim: new SpriteAnimation(anims.idle.left) });
        this.partyManifests.set(p.id, { frameW: m.frameWidth, frameH: m.frameHeight });
      } catch {
        // ignore
      }
    }

    // 적 스프라이트/애니 준비 — textureId가 'slime' 계열이면 pixel art nearest 로드
    for (const e of this.engine.enemies) {
      const tex = e.tpl.textureId;
      if (!tex) continue;
      // 텍스처 로드 (렌더러 중복 방지)
      if (!ctx.renderer.hasTexture(tex) && !this.loadedEnemyTextures.has(tex)) {
        this.loadedEnemyTextures.add(tex);
        await ctx.renderer.loadTexture(tex, `/assets/sprites/${tex}/sheet.png`, {
          scaleMode: 'nearest',
        });
      }
      // 매니페스트 로드
      try {
        const res = await fetch(`/assets/sprites/${tex}/manifest.json`);
        if (!res.ok) continue;
        const m = (await res.json()) as {
          frameWidth: number;
          frameHeight: number;
          cols: number;
          rows: number;
        };
        // 첫 행만 idle 루프로 사용 (cols 프레임, 프레임당 150ms)
        const clip = buildFlatLoopClip(m.frameWidth, m.frameHeight, m.cols, 1, 150, m.cols);
        this.enemyAnims.set(e.id, {
          anim: new SpriteAnimation(clip),
          frameW: m.frameWidth,
          frameH: m.frameHeight,
        });
      } catch {
        // ignore
      }
    }

    // 엔진 이벤트 구독
    this.engine.bus.on('log', (msg) => {
      this.log = msg;
      this.logTimerMs = 0;
    });
    this.engine.bus.on('damage', ({ target, damage, critical }) => {
      this.flashMap.set(target.id, 180);
      const slot = this.slotAnchor(target);
      this.floats.push({
        x: slot.x,
        y: slot.y - 24,
        text: critical ? `${damage}!` : `${damage}`,
        color: critical ? 0xffdd55 : 0xffffff,
        ttlMs: 900,
        vy: -40,
      });
    });
    this.engine.bus.on('phaseChanged', (p) => {
      if (p === 'awaiting-player') {
        this.selection = 'command';
        this.commandCursor = 0;
        this.targetEnemyCursor = this.engine.getLivingEnemies().length > 0 ? 0 : -1;
      } else {
        this.selection = 'idle';
      }
    });
  }

  onExit(): void {
    this.engine.bus.clear();
  }

  update(dtSec: number, ctx: SceneContext): void {
    // 종료 처리 (애니 한번 보여주고 scene pop)
    const p = this.engine.getPhase();
    if (p === 'victory' || p === 'defeat' || p === 'fled') {
      if (!this.ended) {
        this.ended = true;
        if (p === 'victory') {
          const r = this.engine.getResult();
          this.log = `승리! EXP +${r.expGained}, GOLD +${r.goldGained}`;
        } else if (p === 'defeat') {
          this.log = '전멸... 의식이 희미해진다.';
        } else {
          this.log = '전투에서 이탈했다.';
        }
      }
      this.closingTimerMs += dtSec * 1000;
      if (this.closingTimerMs >= 1800) {
        ctx.scenes.pop();
        this.onEnd(this.engine.getResult(), this.engine.party);
      }
      return;
    }

    this.engine.update(dtSec);
    this.logTimerMs += dtSec * 1000;

    // 파티 애니메이션 tick
    for (const p of this.engine.party) {
      const a = this.partyAnims.get(p.id);
      if (a) a.anim.update(dtSec);
    }
    // 적 idle 애니메이션 tick
    for (const e of this.engine.enemies) {
      const a = this.enemyAnims.get(e.id);
      if (a) a.anim.update(dtSec);
    }

    // floating 숫자 & flash ttl
    for (const f of this.floats) {
      f.ttlMs -= dtSec * 1000;
      f.y += f.vy * dtSec;
    }
    this.floats = this.floats.filter((f) => f.ttlMs > 0);
    for (const [id, ttl] of this.flashMap) {
      const nt = ttl - dtSec * 1000;
      if (nt <= 0) this.flashMap.delete(id);
      else this.flashMap.set(id, nt);
    }

    // 입력 처리
    if (this.selection === 'command') this.handleCommandInput(ctx);
    else if (this.selection === 'target-enemy') this.handleTargetInput(ctx);
  }

  private handleCommandInput(ctx: SceneContext): void {
    const input = ctx.input;
    if (input.wasPressed('up')) this.commandCursor = (this.commandCursor + COMMAND_LIST.length - 1) % COMMAND_LIST.length;
    if (input.wasPressed('down')) this.commandCursor = (this.commandCursor + 1) % COMMAND_LIST.length;
    if (input.wasPressed('confirm')) {
      const cmd = COMMAND_LIST[this.commandCursor]!;
      const actor = this.engine.getPendingPlayer();
      if (!actor) return;
      if (cmd.id === 'attack') {
        this.selection = 'target-enemy';
        this.targetEnemyCursor = this.firstLivingEnemyIndex();
      } else if (cmd.id === 'defend') {
        this.submit({ kind: 'defend', actorId: actor.id });
      } else if (cmd.id === 'flee') {
        this.submit({ kind: 'flee', actorId: actor.id });
      }
    }
  }

  private handleTargetInput(ctx: SceneContext): void {
    const input = ctx.input;
    if (input.wasPressed('cancel')) {
      this.selection = 'command';
      return;
    }
    if (input.wasPressed('left') || input.wasPressed('up')) {
      this.targetEnemyCursor = this.prevLivingEnemy(this.targetEnemyCursor);
    }
    if (input.wasPressed('right') || input.wasPressed('down')) {
      this.targetEnemyCursor = this.nextLivingEnemy(this.targetEnemyCursor);
    }
    if (input.wasPressed('confirm')) {
      const actor = this.engine.getPendingPlayer();
      if (!actor) return;
      this.submit({
        kind: 'attack',
        actorId: actor.id,
        target: { scope: 'single-enemy', enemyIdx: this.targetEnemyCursor },
      });
    }
  }

  private submit(a: Action): void {
    this.engine.submitPlayerAction(a);
    this.selection = 'idle';
  }

  private firstLivingEnemyIndex(): number {
    return this.engine.enemies.findIndex((e) => !e.dead);
  }
  private nextLivingEnemy(from: number): number {
    const n = this.engine.enemies.length;
    for (let i = 1; i <= n; i++) {
      const idx = (from + i) % n;
      if (!this.engine.enemies[idx]!.dead) return idx;
    }
    return from;
  }
  private prevLivingEnemy(from: number): number {
    const n = this.engine.enemies.length;
    for (let i = 1; i <= n; i++) {
      const idx = (from - i + n * 2) % n;
      if (!this.engine.enemies[idx]!.dead) return idx;
    }
    return from;
  }

  // ---------------------------------------------------------------------------
  // 렌더링
  // ---------------------------------------------------------------------------

  render(ctx: SceneContext): void {
    const { renderer } = ctx;
    renderer.setCamera(0, 0);

    // 배경 그라디언트 (간단히 두 층 사각형)
    renderer.drawRect(0, 0, BASE_WIDTH, BASE_HEIGHT, 0x1a2238, { alpha: 1 });
    renderer.drawRect(0, BASE_HEIGHT * 0.55, BASE_WIDTH, BASE_HEIGHT * 0.45, 0x0f1730);

    // 적 렌더 (상단)
    for (const e of this.engine.enemies) {
      this.renderEnemy(ctx, e);
    }

    // 파티 렌더 (중앙 하단)
    for (const p of this.engine.party) {
      this.renderPartyMember(ctx, p);
    }

    // UI 하단 패널
    this.renderBottomPanel(ctx);

    // 로그
    this.renderLog(ctx);

    // 타깃 커서
    if (this.selection === 'target-enemy') {
      const e = this.engine.enemies[this.targetEnemyCursor];
      if (e && !e.dead) {
        const p = this.enemyAnchor(e);
        renderer.drawText('▼', p.x - 12, p.y - 90, {
          color: 0xffe38a,
          size: 28,
          fontFamily: UI_FONT,
        });
      }
    }

    // 플로팅 숫자
    for (const f of this.floats) {
      const alpha = Math.max(0, Math.min(1, f.ttlMs / 900));
      renderer.drawText(f.text, f.x, f.y, {
        color: f.color,
        size: 32,
        fontFamily: UI_FONT,
        fontWeight: '700',
        alpha,
      });
    }
  }

  private slotAnchor(c: Combatant): { x: number; y: number } {
    return c.side === 'enemy' ? this.enemyAnchor(c) : this.partyAnchor(c);
  }

  private enemyAnchor(e: Combatant): { x: number; y: number } {
    // 상단 중앙 영역: 2마리면 x = 440/840, y = 280
    const n = this.engine.enemies.length;
    const spacing = 260;
    const centerX = BASE_WIDTH / 2;
    const startX = centerX - ((n - 1) * spacing) / 2;
    return { x: startX + e.slot * spacing, y: 310 };
  }

  private partyAnchor(p: Combatant): { x: number; y: number } {
    // 중앙 하단: 2명이면 x = 440/840, y = 520
    const n = this.engine.party.length;
    const spacing = 260;
    const centerX = BASE_WIDTH / 2;
    const startX = centerX - ((n - 1) * spacing) / 2;
    return { x: startX + p.slot * spacing, y: 520 };
  }

  private renderEnemy(ctx: SceneContext, e: Combatant): void {
    const { renderer } = ctx;
    const { x, y } = this.enemyAnchor(e);
    const flash = this.flashMap.has(e.id);
    const alpha = e.dead ? 0.25 : 1;
    const anim = this.enemyAnims.get(e.id);
    if (anim && e.tpl.textureId) {
      const f = anim.anim.current();
      // 2.4x 정수배 근사: 126×56 → 302×135
      const scale = 2.4;
      const drawW = Math.round(anim.frameW * scale);
      const drawH = Math.round(anim.frameH * scale);
      renderer.drawSprite(e.tpl.textureId, x, y, {
        srcX: f.srcX,
        srcY: f.srcY,
        srcW: f.srcW,
        srcH: f.srcH,
        destW: drawW,
        destH: drawH,
        anchorX: 0.5,
        anchorY: 1,
        alpha,
        tint: flash ? 0xffdddd : 0xffffff,
      });
      // 그림자
      renderer.drawRect(x - drawW / 2 + 16, y - 6, drawW - 32, 10, 0x000000, { alpha: 0.35 });
    } else {
      // 매니페스트 로드 전 또는 텍스처 없는 경우 placeholder
      const w = 120, h = 120;
      const color = flash ? 0xffffff : e.tpl.placeholderColor ?? 0xff88aa;
      renderer.drawRect(x - w / 2, y - h, w, h, color, { alpha });
      renderer.drawRect(x - w / 2 + 8, y - 4, w - 16, 8, 0x000000, { alpha: 0.35 });
    }
    // 이름
    renderer.drawText(e.tpl.name, x, y + 18, {
      color: e.dead ? 0x666666 : 0xffffff,
      size: 16,
      fontFamily: UI_FONT,
    });
  }

  private renderPartyMember(ctx: SceneContext, p: Combatant): void {
    const { renderer } = ctx;
    const { x, y } = this.partyAnchor(p);
    const anim = this.partyAnims.get(p.id);
    const m = this.partyManifests.get(p.id);
    const flash = this.flashMap.has(p.id);
    const alpha = p.dead ? 0.25 : 1;
    if (anim && m && p.tpl.textureId) {
      const f = anim.anim.current();
      const drawH = 160;
      const drawW = Math.round((m.frameW / m.frameH) * drawH);
      renderer.drawSprite(p.tpl.textureId, x, y, {
        srcX: f.srcX,
        srcY: f.srcY,
        srcW: f.srcW,
        srcH: f.srcH,
        destW: drawW,
        destH: drawH,
        anchorX: 0.5,
        anchorY: 1,
        alpha,
        tint: flash ? 0xff8888 : 0xffffff,
      });
    } else {
      renderer.drawRect(x - 50, y - 120, 100, 120, 0x6688ff, { alpha });
    }
  }

  private renderBottomPanel(ctx: SceneContext): void {
    const { renderer } = ctx;
    const panelY = BASE_HEIGHT - 170;
    const panelH = 160;

    // 좌: 파티 상태 패널
    const leftW = 620;
    drawWindow(renderer, 20, panelY, leftW, panelH);
    for (let i = 0; i < this.engine.party.length; i++) {
      const p = this.engine.party[i]!;
      const py = panelY + 14 + i * 70;
      this.renderPartyStatus(ctx, p, 40, py, leftW - 40);
    }

    // 우: 커맨드 박스 (pending player일 때만 표시)
    const cmdX = BASE_WIDTH - 320 - 20;
    const cmdW = 320;
    drawWindow(renderer, cmdX, panelY, cmdW, panelH);
    const pending = this.engine.getPendingPlayer();
    if (pending && this.selection !== 'idle') {
      renderer.drawText(`▸ ${pending.tpl.name}의 차례`, cmdX + 16, panelY + 12, {
        color: 0xffe38a,
        size: 18,
        fontFamily: UI_FONT,
        fontWeight: '600',
      });
      COMMAND_LIST.forEach((cmd, i) => {
        const selected = this.selection === 'command' && this.commandCursor === i;
        const cy = panelY + 50 + i * 30;
        if (selected) {
          renderer.drawText('▶', cmdX + 14, cy, {
            color: 0xffe38a,
            size: 22,
            fontFamily: UI_FONT,
          });
        }
        renderer.drawText(cmd.label, cmdX + 48, cy, {
          color: selected ? 0xffe38a : 0xd0d8e0,
          size: 20,
          fontFamily: UI_FONT,
          fontWeight: selected ? '600' : 'normal',
        });
      });
    } else {
      renderer.drawText('행동 중...', cmdX + 16, panelY + 16, {
        color: 0x99a0b0,
        size: 18,
        fontFamily: UI_FONT,
      });
    }
  }

  private renderPartyStatus(
    ctx: SceneContext,
    p: Combatant,
    x: number,
    y: number,
    w: number,
  ): void {
    const { renderer } = ctx;
    // 이름
    renderer.drawText(p.tpl.name, x, y, {
      color: p.dead ? 0x777777 : 0xffffff,
      size: 18,
      fontFamily: UI_FONT,
      fontWeight: '600',
    });
    // 숫자 HP/MP
    const rightText = `HP ${p.stats.hp}/${p.stats.maxHp}   MP ${p.stats.mp}/${p.stats.maxMp}`;
    renderer.drawText(rightText, x + 180, y, {
      color: 0xd8dbe8,
      size: 16,
      fontFamily: UI_FONT,
    });

    // 바 위치
    const barX = x;
    const barY = y + 28;
    const barW = w - 20;
    // HP 바
    this.drawBar(ctx, barX, barY, barW, 10, p.stats.hp / p.stats.maxHp, 0x5aff7a, 0x333a48);
    // MP 바
    this.drawBar(ctx, barX, barY + 14, barW * 0.6, 8, p.stats.mp / Math.max(1, p.stats.maxMp), 0x5abaff, 0x333a48);
    // ATB 바
    const atbPct = p.atbGauge / ATB_MAX;
    const atbColor = atbPct >= 1 ? 0xffe38a : 0xffcc66;
    this.drawBar(ctx, barX, barY + 26, barW * 0.8, 6, atbPct, atbColor, 0x333a48);
  }

  private drawBar(
    ctx: SceneContext,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    fg: number,
    bg: number,
  ): void {
    const { renderer } = ctx;
    renderer.drawRect(x, y, w, h, bg, { alpha: 1 });
    renderer.drawRect(x, y, Math.max(0, Math.min(1, pct)) * w, h, fg);
  }

  private renderLog(ctx: SceneContext): void {
    const { renderer } = ctx;
    const w = 900;
    const x = (BASE_WIDTH - w) / 2;
    const y = 30;
    drawLabelWindow(renderer, x, y, w, 48, { bgAlpha: 0.82, borderColor: 0xc8d4e8 });
    renderer.drawText(this.log, x + 20, y + 10, {
      color: 0xffffff,
      size: 20,
      fontFamily: UI_FONT,
    });
  }
}
