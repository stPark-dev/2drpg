import { Scene, type SceneContext } from '../core/Scene';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';
import { drawWindow } from '../ui/Window';
import { UI_FONT, UI_COLORS } from '../ui/Ui';
import {
  SaveService,
  formatPlaytime,
  formatSaveTime,
  type SaveFile,
  type SaveLocation,
  type SaveSlot,
} from '../save/SaveService';
import { snapshotParty, type PartyState } from '../party/Party';

export type SaveSlotMode = 'save' | 'load';

export interface SaveSlotSceneOpts {
  mode: SaveSlotMode;
  party: PartyState;
  getLocation: () => SaveLocation;
  /** mode=load 인 경우 슬롯 선택 시 호출. MenuScene이 pop 체인을 수행. */
  onLoadSelected?: (slot: SaveSlot) => void;
}

interface SlotRow {
  slot: SaveSlot;
  file: SaveFile | null;
  isAutosave: boolean;
}

/** 저장/불러오기 슬롯 선택 Scene. 슬롯 3개 + 자동저장 1개. */
export class SaveSlotScene extends Scene {
  private cursor = 0;
  private rows: SlotRow[] = [];
  private feedback: { text: string; color: number; ttlMs: number } | null = null;
  private readonly opts: SaveSlotSceneOpts;

  constructor(opts: SaveSlotSceneOpts) {
    super();
    this.opts = opts;
  }

  isOpaque(): boolean {
    return true;
  }

  getClearColor(): number {
    return 0x0a0f1a;
  }

  onEnter(): void {
    this.rows = SaveService.list();
  }

  onExit(): void {}

  update(dt: number, ctx: SceneContext): void {
    if (this.feedback) {
      this.feedback.ttlMs -= dt * 1000;
      if (this.feedback.ttlMs <= 0) this.feedback = null;
    }

    const input = ctx.input;
    if (input.wasPressed('cancel') || input.wasPressed('menu')) {
      void ctx.scenes.pop();
      return;
    }
    if (input.wasPressed('up')) {
      this.cursor = (this.cursor + this.rows.length - 1) % this.rows.length;
    }
    if (input.wasPressed('down')) {
      this.cursor = (this.cursor + 1) % this.rows.length;
    }
    if (input.wasPressed('confirm')) this.activateSelected(ctx);
  }

  private activateSelected(ctx: SceneContext): void {
    const row = this.rows[this.cursor];
    if (!row) return;

    if (this.opts.mode === 'save') {
      // 자동저장 슬롯은 수동 저장 금지 (자동 타이밍에만 갱신)
      if (row.isAutosave) {
        this.feedback = {
          text: '자동저장 슬롯에는 수동 저장 불가',
          color: 0xff8866,
          ttlMs: 1800,
        };
        return;
      }
      try {
        const file = SaveService.save(row.slot, {
          playtimeMs: 0,
          party: snapshotParty(this.opts.party),
          world: ctx.world.snapshot(),
          location: this.opts.getLocation(),
          summary: this.buildSummary(),
        });
        this.rows = SaveService.list();
        this.feedback = {
          text: `저장 완료 (${formatSaveTime(file.createdAt)})`,
          color: 0x66ff99,
          ttlMs: 1400,
        };
      } catch (e) {
        console.warn(e);
        this.feedback = { text: '저장 실패', color: 0xff6666, ttlMs: 1800 };
      }
    } else {
      if (!row.file) {
        this.feedback = { text: '빈 슬롯', color: 0xff8866, ttlMs: 1200 };
        return;
      }
      this.opts.onLoadSelected?.(row.slot);
    }
  }

  private buildSummary(): string {
    const lvs = this.opts.party.members.map((m) => `Lv.${m.level}`).join('/');
    return `${this.opts.party.members.map((m) => m.name).join(' · ')}  ${lvs}`;
  }

  render(ctx: SceneContext): void {
    const { renderer } = ctx;
    const title = this.opts.mode === 'save' ? '저장' : '불러오기';
    renderer.drawText(title, 40, 24, {
      color: UI_COLORS.textAccent,
      size: 28,
      fontFamily: UI_FONT,
      fontWeight: '600',
    });
    renderer.drawText('↑↓ 선택   Z/Enter 확정   X/ESC 취소', BASE_WIDTH - 360, 30, {
      color: UI_COLORS.textDim,
      size: 14,
      fontFamily: UI_FONT,
    });

    const listX = 40;
    const listY = 80;
    const listW = BASE_WIDTH - 80;
    const rowH = 100;
    const gap = 12;

    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i]!;
      const y = listY + i * (rowH + gap);
      const selected = this.cursor === i;
      drawWindow(renderer, listX, y, listW, rowH, {
        borderColor: selected ? UI_COLORS.cursor : UI_COLORS.panelBorder,
        borderWidth: selected ? 3 : 2,
      });
      const nameColor = selected ? UI_COLORS.textAccent : UI_COLORS.text;
      const label = SaveService.slotLabel(row.slot);
      renderer.drawText(label, listX + 20, y + 14, {
        color: nameColor,
        size: 22,
        fontFamily: UI_FONT,
        fontWeight: '600',
      });
      if (row.file) {
        renderer.drawText(row.file.summary ?? '(세이브)', listX + 20, y + 44, {
          color: UI_COLORS.text,
          size: 16,
          fontFamily: UI_FONT,
        });
        const meta = `${formatSaveTime(row.file.createdAt)}   플레이타임 ${formatPlaytime(
          row.file.playtimeMs,
        )}   맵 ${row.file.location.mapId} (${row.file.location.tileX},${row.file.location.tileY})`;
        renderer.drawText(meta, listX + 20, y + 70, {
          color: UI_COLORS.textDim,
          size: 13,
          fontFamily: UI_FONT,
        });
      } else {
        renderer.drawText('— 비어 있음 —', listX + 20, y + 50, {
          color: UI_COLORS.textDim,
          size: 18,
          fontFamily: UI_FONT,
        });
      }
    }

    if (this.feedback) {
      const fbY = BASE_HEIGHT - 60;
      renderer.drawText(this.feedback.text, 40, fbY, {
        color: this.feedback.color,
        size: 18,
        fontFamily: UI_FONT,
        fontWeight: '600',
      });
    }
  }
}
