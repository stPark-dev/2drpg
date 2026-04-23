/**
 * 2D 탑다운 카메라. 위치는 월드 좌표의 좌상단을 가리킨다.
 * setBounds로 맵 경계를 설정하면 centerOn/update 호출 시 자동으로 clamp 된다.
 * Phase 2에서 TileMap과 연결하고 Renderer 쪽에 카메라 변환을 적용할 예정.
 */
export class Camera {
  x = 0;
  y = 0;
  readonly viewWidth: number;
  readonly viewHeight: number;

  private hasBounds = false;
  private boundsX = 0;
  private boundsY = 0;
  private boundsW = 0;
  private boundsH = 0;

  constructor(viewWidth: number, viewHeight: number) {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
  }

  setBounds(x: number, y: number, w: number, h: number): void {
    this.hasBounds = true;
    this.boundsX = x;
    this.boundsY = y;
    this.boundsW = w;
    this.boundsH = h;
    this.clamp();
  }

  clearBounds(): void {
    this.hasBounds = false;
  }

  centerOn(worldX: number, worldY: number): void {
    this.x = Math.round(worldX - this.viewWidth / 2);
    this.y = Math.round(worldY - this.viewHeight / 2);
    this.clamp();
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: wx - this.x, y: wy - this.y };
  }

  private clamp(): void {
    if (!this.hasBounds) return;
    const maxX = this.boundsX + Math.max(0, this.boundsW - this.viewWidth);
    const maxY = this.boundsY + Math.max(0, this.boundsH - this.viewHeight);
    if (this.x < this.boundsX) this.x = this.boundsX;
    if (this.y < this.boundsY) this.y = this.boundsY;
    if (this.x > maxX) this.x = maxX;
    if (this.y > maxY) this.y = maxY;
  }
}
