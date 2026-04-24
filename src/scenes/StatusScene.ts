import { Scene, type SceneContext } from '../core/Scene';
import { BASE_HEIGHT, BASE_WIDTH } from '../constants';
import { drawWindow } from '../ui/Window';
import { UI_FONT, UI_COLORS } from '../ui/Ui';
import type { PartyState } from '../party/Party';

export interface StatusSceneOpts {
  party: PartyState;
}

/**
 * 파티원 스탯 상세. 좌측에 멤버 목록(탭), 우측에 선택된 멤버의 스탯.
 * cancel/menu로 pop.
 */
export class StatusScene extends Scene {
  private cursor = 0;
  private readonly party: PartyState;

  constructor(opts: StatusSceneOpts) {
    super();
    this.party = opts.party;
  }

  isOpaque(): boolean {
    return true;
  }

  getClearColor(): number {
    return 0x0a0f1a;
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
      this.cursor = (this.cursor + this.party.members.length - 1) % this.party.members.length;
    }
    if (input.wasPressed('down')) {
      this.cursor = (this.cursor + 1) % this.party.members.length;
    }
  }

  render(ctx: SceneContext): void {
    const { renderer } = ctx;
    renderer.drawText('상태', 40, 24, {
      color: UI_COLORS.textAccent,
      size: 28,
      fontFamily: UI_FONT,
      fontWeight: '600',
    });
    renderer.drawText('↑↓ 이동   X/ESC 닫기', BASE_WIDTH - 280, 30, {
      color: UI_COLORS.textDim,
      size: 14,
      fontFamily: UI_FONT,
    });

    // 좌: 멤버 목록
    const listW = 280;
    const listX = 40;
    const listY = 80;
    const listH = 80 + this.party.members.length * 54;
    drawWindow(renderer, listX, listY, listW, listH);
    for (let i = 0; i < this.party.members.length; i++) {
      const m = this.party.members[i]!;
      const y = listY + 24 + i * 54;
      const selected = this.cursor === i;
      if (selected) {
        renderer.drawText('▶', listX + 14, y, {
          color: UI_COLORS.cursor,
          size: 22,
          fontFamily: UI_FONT,
        });
      }
      renderer.drawText(m.name, listX + 44, y, {
        color: selected ? UI_COLORS.text : UI_COLORS.textDim,
        size: 20,
        fontFamily: UI_FONT,
        fontWeight: selected ? '600' : 'normal',
      });
      renderer.drawText(`Lv.${m.level}`, listX + 44, y + 22, {
        color: UI_COLORS.textDim,
        size: 14,
        fontFamily: UI_FONT,
      });
    }

    // 우: 상세
    const m = this.party.members[this.cursor];
    if (!m) return;
    const detailX = 360;
    const detailY = 80;
    const detailW = BASE_WIDTH - detailX - 40;
    const detailH = BASE_HEIGHT - detailY - 40;
    drawWindow(renderer, detailX, detailY, detailW, detailH);

    renderer.drawText(`${m.name}   Lv.${m.level}`, detailX + 24, detailY + 20, {
      color: UI_COLORS.text,
      size: 26,
      fontFamily: UI_FONT,
      fontWeight: '600',
    });
    renderer.drawText(`EXP ${m.exp}`, detailX + 24, detailY + 60, {
      color: UI_COLORS.textDim,
      size: 16,
      fontFamily: UI_FONT,
    });

    const barY = detailY + 100;
    this.renderBar(ctx, detailX + 24, barY, detailW - 48, 20, m.hp, m.stats.maxHp, UI_COLORS.bar);
    renderer.drawText(`HP  ${m.hp} / ${m.stats.maxHp}`, detailX + 24, barY - 22, {
      color: UI_COLORS.text,
      size: 16,
      fontFamily: UI_FONT,
    });
    this.renderBar(
      ctx,
      detailX + 24,
      barY + 54,
      detailW - 48,
      16,
      m.mp,
      m.stats.maxMp,
      UI_COLORS.mpBar,
    );
    renderer.drawText(`MP  ${m.mp} / ${m.stats.maxMp}`, detailX + 24, barY + 32, {
      color: UI_COLORS.text,
      size: 16,
      fontFamily: UI_FONT,
    });

    // 스탯 그리드
    const statsY = barY + 120;
    const labelColor = UI_COLORS.textDim;
    const valueColor = UI_COLORS.text;
    const labels: Array<[string, number]> = [
      ['공격', m.stats.atk],
      ['방어', m.stats.def],
      ['마법', m.stats.mag],
      ['마저', m.stats.res],
      ['속도', m.stats.spd],
      ['행운', m.stats.luck],
    ];
    const cellW = Math.floor((detailW - 48) / 3);
    for (let i = 0; i < labels.length; i++) {
      const [lab, val] = labels[i]!;
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = detailX + 24 + col * cellW;
      const y = statsY + row * 46;
      renderer.drawText(lab, x, y, {
        color: labelColor,
        size: 14,
        fontFamily: UI_FONT,
      });
      renderer.drawText(String(val), x, y + 18, {
        color: valueColor,
        size: 22,
        fontFamily: UI_FONT,
        fontWeight: '600',
      });
    }
  }

  private renderBar(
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
    renderer.drawRect(x, y, w, h, UI_COLORS.barBg, { layer: 'ui' });
    const ratio = max > 0 ? Math.max(0, Math.min(1, cur / max)) : 0;
    renderer.drawRect(x, y, Math.round(w * ratio), h, color, { layer: 'ui' });
  }
}
