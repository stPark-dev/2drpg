import { Scene, type SceneContext } from '../core/Scene';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';
import { drawWindow } from '../ui/Window';
import { UI_FONT, UI_COLORS } from '../ui/Ui';
import type { PartyState } from '../party/Party';
import type { SaveLocation } from '../save/SaveService';
import { StatusScene } from './StatusScene';
import { SaveSlotScene } from './SaveSlotScene';
import { ConfigScene } from './ConfigScene';

export interface MenuSceneOpts {
  party: PartyState;
  /** 현재 위치. 저장 시 SaveFile.location에 들어간다. */
  getLocation: () => SaveLocation;
  /** 불러오기가 성공해서 파일을 받았을 때 FieldScene이 상태를 리셋하도록 위임. */
  onLoadRequested: (slot: number) => void;
}

type MenuItemId = 'status' | 'save' | 'load' | 'config' | 'close';
interface MenuItem {
  readonly id: MenuItemId;
  readonly label: string;
}

const ITEMS: readonly MenuItem[] = [
  { id: 'status', label: '상태' },
  { id: 'save', label: '저장' },
  { id: 'load', label: '불러오기' },
  { id: 'config', label: '설정' },
  { id: 'close', label: '닫기' },
];

/**
 * 일시정지 메뉴. FieldScene 위에 반투명 오버레이로 띄운다.
 *  - 왼쪽: 파티 요약 (레벨/HP/MP/Gold)
 *  - 오른쪽: 메뉴 리스트
 *  - cancel/menu 키로 즉시 닫기
 */
export class MenuScene extends Scene {
  private cursor = 0;
  private readonly opts: MenuSceneOpts;

  constructor(opts: MenuSceneOpts) {
    super();
    this.opts = opts;
  }

  isOpaque(): boolean {
    return false;
  }

  onEnter(): void {}
  onExit(): void {}

  update(_dt: number, ctx: SceneContext): void {
    const input = ctx.input;
    if (input.wasPressed('cancel') || input.wasPressed('menu')) {
      void ctx.scenes.pop();
      return;
    }
    if (input.wasPressed('up')) {
      this.cursor = (this.cursor + ITEMS.length - 1) % ITEMS.length;
    }
    if (input.wasPressed('down')) {
      this.cursor = (this.cursor + 1) % ITEMS.length;
    }
    if (input.wasPressed('confirm')) {
      this.selectCurrent(ctx);
    }
  }

  private selectCurrent(ctx: SceneContext): void {
    const item = ITEMS[this.cursor]!;
    switch (item.id) {
      case 'status':
        void ctx.scenes.push(new StatusScene({ party: this.opts.party }));
        break;
      case 'save':
        void ctx.scenes.push(
          new SaveSlotScene({
            mode: 'save',
            party: this.opts.party,
            getLocation: this.opts.getLocation,
          }),
        );
        break;
      case 'load':
        void ctx.scenes.push(
          new SaveSlotScene({
            mode: 'load',
            party: this.opts.party,
            getLocation: this.opts.getLocation,
            onLoadSelected: (slot: number) => {
              // 로드 후 메뉴까지 같이 닫고 필드로 복귀 후 상태 적용
              void ctx.scenes.pop(); // SaveSlotScene
              void ctx.scenes.pop(); // MenuScene
              this.opts.onLoadRequested(slot);
            },
          }),
        );
        break;
      case 'config':
        void ctx.scenes.push(new ConfigScene());
        break;
      case 'close':
        void ctx.scenes.pop();
        break;
    }
  }

  // onResume: sub-scene pop 뒤 이 화면으로 돌아옴. 커서 유지.

  render(ctx: SceneContext): void {
    const { renderer } = ctx;

    // 반투명 딤
    renderer.drawRect(0, 0, BASE_WIDTH, BASE_HEIGHT, 0x000000, { alpha: 0.55, layer: 'ui' });

    // 메뉴 패널 (오른쪽)
    const menuW = 300;
    const menuH = 60 + ITEMS.length * 46;
    const menuX = BASE_WIDTH - menuW - 40;
    const menuY = 40;
    drawWindow(renderer, menuX, menuY, menuW, menuH);
    renderer.drawText('메뉴', menuX + 20, menuY + 14, {
      color: UI_COLORS.textAccent,
      size: 22,
      fontFamily: UI_FONT,
      fontWeight: '600',
    });
    for (let i = 0; i < ITEMS.length; i++) {
      const it = ITEMS[i]!;
      const y = menuY + 56 + i * 46;
      const selected = this.cursor === i;
      if (selected) {
        renderer.drawText('▶', menuX + 16, y, {
          color: UI_COLORS.cursor,
          size: 22,
          fontFamily: UI_FONT,
        });
      }
      renderer.drawText(it.label, menuX + 46, y, {
        color: selected ? UI_COLORS.text : UI_COLORS.textDim,
        size: 20,
        fontFamily: UI_FONT,
        fontWeight: selected ? '600' : 'normal',
      });
    }

    // 파티 패널 (왼쪽)
    const partyW = 460;
    const partyH = 60 + this.opts.party.members.length * 74 + 36;
    const partyX = 40;
    const partyY = 40;
    drawWindow(renderer, partyX, partyY, partyW, partyH);
    renderer.drawText('파티', partyX + 20, partyY + 14, {
      color: UI_COLORS.textAccent,
      size: 22,
      fontFamily: UI_FONT,
      fontWeight: '600',
    });
    for (let i = 0; i < this.opts.party.members.length; i++) {
      const m = this.opts.party.members[i]!;
      const y = partyY + 56 + i * 74;
      renderer.drawText(`${m.name}  Lv.${m.level}`, partyX + 20, y, {
        color: UI_COLORS.text,
        size: 18,
        fontFamily: UI_FONT,
        fontWeight: '600',
      });
      this.renderStatBar(
        ctx,
        partyX + 20,
        y + 28,
        partyW - 40,
        10,
        m.hp,
        m.stats.maxHp,
        UI_COLORS.bar,
      );
      this.renderStatBar(
        ctx,
        partyX + 20,
        y + 44,
        partyW - 40,
        8,
        m.mp,
        m.stats.maxMp,
        UI_COLORS.mpBar,
      );
      renderer.drawText(
        `HP ${m.hp}/${m.stats.maxHp}   MP ${m.mp}/${m.stats.maxMp}   EXP ${m.exp}`,
        partyX + 20,
        y + 56,
        { color: UI_COLORS.textDim, size: 13, fontFamily: UI_FONT },
      );
    }
    // Gold
    const goldY = partyY + partyH - 30;
    renderer.drawText(`골드: ${this.opts.party.gold}`, partyX + 20, goldY, {
      color: UI_COLORS.textAccent,
      size: 16,
      fontFamily: UI_FONT,
    });
  }

  private renderStatBar(
    ctx: SceneContext,
    x: number,
    y: number,
    w: number,
    h: number,
    cur: number,
    max: number,
    color: number,
  ): void {
    const { renderer } = ctx;
    renderer.drawRect(x, y, w, h, UI_COLORS.barBg, { alpha: 0.9, layer: 'ui' });
    const ratio = max > 0 ? Math.max(0, Math.min(1, cur / max)) : 0;
    renderer.drawRect(x, y, Math.round(w * ratio), h, color, { layer: 'ui' });
  }
}
