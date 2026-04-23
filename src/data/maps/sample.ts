import type { TiledMapJson, TileDefOverrides } from '../../world/TileMapLoader';

/**
 * Phase 2 샘플 맵. Tiled가 export하는 .tmj JSON과 동일한 구조.
 * 코드로 생성하여 일부러 보관 — 실제 Tiled 에디터로 만든 맵도 동일 경로로 로드 가능.
 */

const W = 32;
const H = 24;

// gid 규약
const GRASS = 1;
const PATH = 2;
const WATER = 3;
const TREE = 4;

function buildData(): number[] {
  const data = new Array<number>(W * H).fill(GRASS);

  // 테두리 나무 벽
  for (let x = 0; x < W; x++) {
    data[x] = TREE;
    data[(H - 1) * W + x] = TREE;
  }
  for (let y = 0; y < H; y++) {
    data[y * W] = TREE;
    data[y * W + (W - 1)] = TREE;
  }

  // 연못 (좌상단)
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 5; dx++) {
      data[(3 + dy) * W + (3 + dx)] = WATER;
    }
  }

  // 가로 돌길 (중앙 y=12)
  for (let x = 2; x < W - 2; x++) {
    data[12 * W + x] = PATH;
  }
  // 세로 돌길 (x=16)
  for (let y = 6; y < 18; y++) {
    data[y * W + 16] = PATH;
  }

  // 흩어진 나무들
  const scatter: Array<[number, number]> = [
    [10, 6],
    [22, 6],
    [10, 8],
    [22, 8],
    [12, 18],
    [20, 18],
    [25, 3],
    [26, 4],
    [6, 20],
    [7, 20],
  ];
  for (const [x, y] of scatter) data[y * W + x] = TREE;

  return data;
}

const TS = 48;

export const sampleMapJson: TiledMapJson = {
  width: W,
  height: H,
  tilewidth: TS,
  tileheight: TS,
  orientation: 'orthogonal',
  infinite: false,
  layers: [
    {
      name: 'ground',
      type: 'tilelayer',
      width: W,
      height: H,
      data: buildData(),
      visible: true,
      opacity: 1,
    },
    {
      name: 'objects',
      type: 'objectgroup',
      objects: [
        {
          id: 1,
          name: 'player_spawn',
          type: 'spawn',
          x: 8 * TS,
          y: 14 * TS,
          width: TS,
          height: TS,
          properties: [{ name: 'facing', value: 'down' }],
        },
        {
          id: 2,
          name: 'npc1',
          type: 'npc',
          x: 18 * TS,
          y: 14 * TS,
          width: TS,
          height: TS,
          properties: [
            { name: 'sprite', value: 'woman' },
            { name: 'facing', value: 'left' },
          ],
        },
      ],
    },
  ],
  tilesets: [
    {
      firstgid: 1,
      name: 'terrain',
      tilewidth: TS,
      tileheight: TS,
      tilecount: 4,
      columns: 4,
      tiles: [
        { id: 0, type: 'grass', properties: [{ name: 'passable', value: true }] },
        { id: 1, type: 'path', properties: [{ name: 'passable', value: true }] },
        { id: 2, type: 'water', properties: [{ name: 'passable', value: false }] },
        { id: 3, type: 'tree', properties: [{ name: 'passable', value: false }] },
      ],
    },
  ],
};

/**
 * 실제 타일셋 이미지가 없으므로 gid별로 렌더 색을 여기서 지정.
 * 실제 타일셋이 붙으면 이 테이블 없이 스프라이트 렌더로 전환.
 */
export const sampleMapTileOverrides: TileDefOverrides = {
  [GRASS]: { color: 0x4a7a3a, passable: true, name: 'grass' },
  [PATH]: { color: 0xc2a878, passable: true, name: 'path' },
  [WATER]: { color: 0x4a6fa5, passable: false, name: 'water' },
  [TREE]: { color: 0x2d5a27, passable: false, name: 'tree' },
};
