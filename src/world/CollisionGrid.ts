import type { TileMap, TileGid } from './TileMap';

/**
 * TileMap에서 각 타일의 통과 가능 여부를 미리 계산한다.
 * "collision" 이름을 가진 레이어가 있으면 그 레이어의 gid !== 0을 충돌로 간주.
 * 없으면 모든 타일 레이어를 검사하여 tiles 테이블에 등록된 passable=false 타일을 충돌로.
 */
export class CollisionGrid {
  readonly width: number;
  readonly height: number;
  private readonly blocked: Uint8Array;

  constructor(map: TileMap) {
    this.width = map.width;
    this.height = map.height;
    this.blocked = new Uint8Array(map.width * map.height);

    const collisionLayer = map.layers.find((l) => l.name === 'collision');
    if (collisionLayer) {
      for (let i = 0; i < collisionLayer.data.length; i++) {
        if (collisionLayer.data[i] !== 0) this.blocked[i] = 1;
      }
      return;
    }

    // fallback: 렌더 레이어들을 읽어 non-passable 타일을 블록.
    for (const layer of map.layers) {
      if (layer.name === 'objects') continue;
      for (let i = 0; i < layer.data.length; i++) {
        const gid = layer.data[i]!;
        if (gid === 0) continue;
        const def = map.tiles.get(gid as TileGid);
        if (def && !def.passable) this.blocked[i] = 1;
      }
    }
  }

  isBlocked(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return true;
    return this.blocked[ty * this.width + tx] === 1;
  }

  isPassable(tx: number, ty: number): boolean {
    return !this.isBlocked(tx, ty);
  }
}
