export type TileGid = number; // 0 = 비어있음, >=1 = 실제 타일

export interface TileLayer {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly data: readonly TileGid[]; // row-major
  readonly visible: boolean;
  readonly opacity: number;
  readonly order: number;
}

export interface MapObject {
  readonly id: number;
  readonly name: string;
  /** Tiled object의 "type" 필드 (우리 규약: 'npc' | 'spawn' | 'trigger' ...) */
  readonly type: string;
  /** 월드 좌표(px). Tiled는 left-bottom 기준이지만 로더에서 left-top로 정규화한다. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly properties: Readonly<Record<string, string | number | boolean>>;
}

export interface TileDef {
  readonly gid: TileGid;
  /** 색 사각형 렌더용 (Phase 2 플레이스홀더 타일). */
  readonly color: number;
  readonly passable: boolean;
  readonly name?: string;
}

export interface TileMap {
  readonly width: number; // tiles
  readonly height: number; // tiles
  readonly tileWidth: number; // px
  readonly tileHeight: number; // px
  readonly layers: readonly TileLayer[];
  readonly objects: readonly MapObject[];
  /** gid → 정의 맵. 로더가 채운다. */
  readonly tiles: ReadonlyMap<TileGid, TileDef>;
  readonly bgm?: string;
}

export function pixelWidth(map: TileMap): number {
  return map.width * map.tileWidth;
}

export function pixelHeight(map: TileMap): number {
  return map.height * map.tileHeight;
}
