#!/usr/bin/env node
/**
 * 스프라이트 시트 전처리.
 *
 * 주요 기능
 *  1. 흰(또는 지정 색) 배경을 투명화 (tolerance + edge ramp).
 *  2. 그리드 자동 검출 (whitespace 밴드) 또는 수동 지정.
 *  3. 각 셀의 content 바운딩 박스를 찾아 정규화(foot-aligned, 공통 출력 크기)
 *     → 애니메이션에서 캐릭터 위치가 흔들리지 않도록.
 *  4. 출력: sheet.png(알파 입혀진 원본) + 정규화된 셀 PNG + manifest.json.
 *
 * 사용
 *  pnpm sprite:slice --in <입력.png> --out <폴더>
 *                    [--auto-detect | --cols C --rows R | --frame-w W --frame-h H]
 *                    [--labels-rows down,left,right,up]
 *                    [--no-normalize]
 *                    [--key 255,255,255] [--tolerance 28] [--ramp 24]
 *                    [--whitespace-threshold 245] [--bbox-alpha 16]
 *
 * 기본 동작: 그리드가 명시되지 않으면 auto-detect, 추출 후 정규화.
 */

import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { join, resolve } from 'node:path';

function parseKey(s) {
  const parts = s.split(',').map((v) => parseInt(v.trim(), 10));
  if (parts.length !== 3 || parts.some((v) => Number.isNaN(v) || v < 0 || v > 255)) {
    throw new Error(`--key 형식 오류: "${s}" (예: "255,255,255")`);
  }
  return { r: parts[0], g: parts[1], b: parts[2] };
}
function int(v, name) {
  const n = parseInt(v, 10);
  if (Number.isNaN(n) || n <= 0) throw new Error(`--${name} 는 양의 정수여야 합니다: "${v}"`);
  return n;
}
function bool(v) {
  if (v === undefined) return undefined;
  return v === true || v === 'true' || v === '1';
}

/** raw RGBA 버퍼에 chroma-key 적용 (in-place). */
function applyChromaKey(buf, w, h, key, tolerance, ramp) {
  const total = w * h;
  const tolSq = tolerance * tolerance;
  const rampEnd = tolerance + ramp;
  const rampEndSq = rampEnd * rampEnd;
  let removed = 0;
  let partial = 0;
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const dr = buf[idx] - key.r;
    const dg = buf[idx + 1] - key.g;
    const db = buf[idx + 2] - key.b;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq < tolSq) {
      buf[idx + 3] = 0;
      removed++;
    } else if (distSq < rampEndSq) {
      const dist = Math.sqrt(distSq);
      const frac = (dist - tolerance) / ramp;
      buf[idx + 3] = Math.round(buf[idx + 3] * frac);
      partial++;
    }
  }
  return { removed, partial, total };
}

/** content/whitespace 밴드 검출. brightFn(i) 가 threshold 이상이면 whitespace. */
function findContentBands(brightFn, total, threshold) {
  const bands = [];
  let start = null;
  for (let i = 0; i < total; i++) {
    const isContent = brightFn(i) < threshold;
    if (isContent && start === null) start = i;
    else if (!isContent && start !== null) {
      bands.push({ start, end: i - 1, length: i - start });
      start = null;
    }
  }
  if (start !== null) bands.push({ start, end: total - 1, length: total - start });
  return bands;
}

/** 작은 잡음 밴드 (짧은 길이 < minLen) 를 제거 & 병합. */
function cleanBands(bands, minLen, mergeGap) {
  const big = bands.filter((b) => b.length >= minLen);
  if (big.length <= 1) return big;
  const merged = [big[0]];
  for (let i = 1; i < big.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = big[i];
    if (cur.start - prev.end <= mergeGap) {
      prev.end = cur.end;
      prev.length = prev.end - prev.start + 1;
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

/** 인접 밴드 사이 중간점을 grid 경계로 사용. 시작/끝에는 이미지 경계를 사용. */
function bandsToCells(bands, totalLength) {
  const cells = [];
  for (let i = 0; i < bands.length; i++) {
    const prevEnd = i === 0 ? -1 : bands[i - 1].end;
    const curStart = bands[i].start;
    const curEnd = bands[i].end;
    const nextStart = i === bands.length - 1 ? totalLength : bands[i + 1].start;
    const cellStart = Math.round((prevEnd + curStart) / 2 + 0.5); // 이전 whitespace 중간 (근사)
    const cellEnd = Math.round((curEnd + nextStart) / 2);
    cells.push({
      start: Math.max(0, cellStart),
      end: Math.min(totalLength - 1, cellEnd),
    });
  }
  return cells;
}

/** (x, y, w, h) 영역에서 alpha >= alphaThreshold 인 픽셀의 bbox. 없으면 null. */
function cellBBox(buf, imgW, region, alphaThreshold) {
  const { x, y, w, h } = region;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const idx = ((y + j) * imgW + (x + i)) * 4;
      if (buf[idx + 3] >= alphaThreshold) {
        if (i < minX) minX = i;
        if (j < minY) minY = j;
        if (i > maxX) maxX = i;
        if (j > maxY) maxY = j;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

async function main() {
  const { values } = parseArgs({
    options: {
      in: { type: 'string' },
      out: { type: 'string' },
      'auto-detect': { type: 'boolean' },
      cols: { type: 'string' },
      rows: { type: 'string' },
      'frame-w': { type: 'string' },
      'frame-h': { type: 'string' },
      'no-normalize': { type: 'boolean' },
      key: { type: 'string', default: '255,255,255' },
      tolerance: { type: 'string', default: '28' },
      ramp: { type: 'string', default: '24' },
      'whitespace-threshold': { type: 'string', default: '245' },
      'bbox-alpha': { type: 'string', default: '16' },
      'labels-rows': { type: 'string' },
    },
    allowPositionals: false,
  });

  if (!values.in || !values.out) {
    console.error('사용: slice-sprite --in <input.png> --out <dir> [--auto-detect | --cols C --rows R | --frame-w W --frame-h H]');
    process.exit(1);
  }

  const inputPath = resolve(values.in);
  const outDir = resolve(values.out);
  const key = parseKey(values.key);
  const tolerance = int(values.tolerance, 'tolerance');
  const ramp = int(values.ramp, 'ramp');
  const whitespaceThreshold = int(values['whitespace-threshold'], 'whitespace-threshold');
  const bboxAlpha = int(values['bbox-alpha'], 'bbox-alpha');
  const normalize = !bool(values['no-normalize']);
  const labelsRows = values['labels-rows']
    ? values['labels-rows'].split(',').map((s) => s.trim())
    : null;

  const explicitGrid =
    (values['frame-w'] && values['frame-h']) || (values.cols && values.rows);
  const autoDetect = bool(values['auto-detect']) || !explicitGrid;

  // 1. 로드
  const { data: raw0, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = Buffer.from(raw0); // mutable
  const W = info.width;
  const H = info.height;
  console.log(`입력: ${inputPath} (${W}×${H})`);

  // 2. chroma-key
  const ck = applyChromaKey(raw, W, H, key, tolerance, ramp);
  const pct = (n) => ((n / ck.total) * 100).toFixed(1);
  console.log(
    `chroma-key(${key.r},${key.g},${key.b} tol=${tolerance} ramp=${ramp}): ` +
      `투명 ${pct(ck.removed)}%  부분투명 ${pct(ck.partial)}%  남음 ${pct(ck.total - ck.removed - ck.partial)}%`,
  );

  // 3. 그리드 결정
  let cellsX, cellsY;
  if (autoDetect) {
    // alpha > bboxAlpha 픽셀이 있는 행/열을 content로 간주. 나머지는 whitespace.
    const colContentCount = new Uint32Array(W);
    const rowContentCount = new Uint32Array(H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const a = raw[(y * W + x) * 4 + 3];
        if (a >= bboxAlpha) {
          colContentCount[x]++;
          rowContentCount[y]++;
        }
      }
    }
    const rowBands = cleanBands(
      findContentBands((y) => (rowContentCount[y] === 0 ? 255 : 0), H, 128),
      4,  // 4픽셀 미만 밴드 무시
      6,  // 6픽셀 이하 gap은 같은 행으로 병합
    );
    const colBands = cleanBands(
      findContentBands((x) => (colContentCount[x] === 0 ? 255 : 0), W, 128),
      4,
      6,
    );
    cellsY = bandsToCells(rowBands, H);
    cellsX = bandsToCells(colBands, W);
    console.log(`auto-detect: ${cellsX.length} cols × ${cellsY.length} rows`);
    console.log(`  cols:`, cellsX.map((c) => `${c.start}..${c.end}`).join('  '));
    console.log(`  rows:`, cellsY.map((c) => `${c.start}..${c.end}`).join('  '));
  } else {
    let frameW, frameH, cols, rows;
    if (values['frame-w'] && values['frame-h']) {
      frameW = int(values['frame-w'], 'frame-w');
      frameH = int(values['frame-h'], 'frame-h');
      cols = Math.floor(W / frameW);
      rows = Math.floor(H / frameH);
    } else {
      cols = int(values.cols, 'cols');
      rows = int(values.rows, 'rows');
      frameW = Math.floor(W / cols);
      frameH = Math.floor(H / rows);
    }
    cellsX = Array.from({ length: cols }, (_, c) => ({ start: c * frameW, end: (c + 1) * frameW - 1 }));
    cellsY = Array.from({ length: rows }, (_, r) => ({ start: r * frameH, end: (r + 1) * frameH - 1 }));
    console.log(`수동 그리드: ${cols} cols × ${rows} rows (${frameW}×${frameH} px)`);
  }

  const cols = cellsX.length;
  const rows = cellsY.length;
  if (cols < 1 || rows < 1) throw new Error(`셀 개수 오류 (cols=${cols}, rows=${rows})`);
  if (labelsRows && labelsRows.length !== rows) {
    throw new Error(`--labels-rows 개수(${labelsRows.length})가 rows(${rows})와 다릅니다`);
  }

  // 4. 각 셀의 content bbox 측정
  const cellInfos = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const region = {
        x: cellsX[c].start,
        y: cellsY[r].start,
        w: cellsX[c].end - cellsX[c].start + 1,
        h: cellsY[r].end - cellsY[r].start + 1,
      };
      const bbox = cellBBox(raw, W, region, bboxAlpha);
      cellInfos.push({ r, c, region, bbox });
    }
  }

  // 5. 정규화 모드: 공통 출력 크기 결정 (bbox 최대 + 약간의 여백)
  let outW = 0;
  let outH = 0;
  if (normalize) {
    for (const info of cellInfos) {
      if (!info.bbox) continue;
      if (info.bbox.w > outW) outW = info.bbox.w;
      if (info.bbox.h > outH) outH = info.bbox.h;
    }
    if (outW === 0 || outH === 0) {
      throw new Error('content bbox 없음 — chroma-key 너무 공격적이거나 이미지가 비어있음');
    }
    // 가장자리 잘림 방지용 여백
    outW += 4;
    outH += 4;
    console.log(`정규화 출력 크기: ${outW}×${outH} (foot-aligned 하단 중앙)`);
  } else {
    // 비정규화: 모든 셀의 region 크기의 최대 (sharp.extract에 동일 size 넣으려고)
    for (const info of cellInfos) {
      if (info.region.w > outW) outW = info.region.w;
      if (info.region.h > outH) outH = info.region.h;
    }
    console.log(`원본 셀 크기 사용 (정규화 안 함). 최대 ${outW}×${outH}`);
  }

  // 6. 출력
  await mkdir(outDir, { recursive: true });

  // 원본 알파 적용 버전 (참조/디버그용)
  await sharp(raw, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(join(outDir, 'original_alpha.png'));

  // 각 셀 normalized 프레임 준비
  const normalizedCells = []; // { buf, r, c }
  const framesGrid = [];
  for (let r = 0; r < rows; r++) {
    const rowLabel = labelsRows ? labelsRows[r] : null;
    const rowPaths = [];
    for (let c = 0; c < cols; c++) {
      const info = cellInfos[r * cols + c];
      const name = rowLabel ? `${rowLabel}_${c}.png` : `r${r}c${c}.png`;
      const cellPath = join(outDir, name);

      // 출력 캔버스(outW × outH)에 알파로 채워진 버퍼 생성
      const canvas = Buffer.alloc(outW * outH * 4, 0);

      if (normalize && info.bbox) {
        const destX = Math.round((outW - info.bbox.w) / 2);
        const destY = outH - info.bbox.h - 2; // bottom padding 2px
        const srcX = info.region.x + info.bbox.x;
        const srcY = info.region.y + info.bbox.y;
        // bbox 영역 복사
        for (let j = 0; j < info.bbox.h; j++) {
          for (let i = 0; i < info.bbox.w; i++) {
            const sIdx = ((srcY + j) * W + (srcX + i)) * 4;
            const dIdx = ((destY + j) * outW + (destX + i)) * 4;
            canvas[dIdx] = raw[sIdx];
            canvas[dIdx + 1] = raw[sIdx + 1];
            canvas[dIdx + 2] = raw[sIdx + 2];
            canvas[dIdx + 3] = raw[sIdx + 3];
          }
        }
      } else {
        // 비정규화: 셀 region 을 canvas 좌상단에 그대로
        const srcX = info.region.x;
        const srcY = info.region.y;
        for (let j = 0; j < info.region.h; j++) {
          for (let i = 0; i < info.region.w; i++) {
            const sIdx = ((srcY + j) * W + (srcX + i)) * 4;
            const dIdx = (j * outW + i) * 4;
            canvas[dIdx] = raw[sIdx];
            canvas[dIdx + 1] = raw[sIdx + 1];
            canvas[dIdx + 2] = raw[sIdx + 2];
            canvas[dIdx + 3] = raw[sIdx + 3];
          }
        }
      }

      await sharp(canvas, { raw: { width: outW, height: outH, channels: 4 } })
        .png({ compressionLevel: 9 })
        .toFile(cellPath);

      normalizedCells.push({ buf: canvas, r, c });
      rowPaths.push(name);
    }
    framesGrid.push(rowPaths);
  }
  console.log(`✓ 개별 셀 ${rows * cols}장`);

  // 정규화된 sheet 조립 (엔진이 srcRect로 사용)
  const sheetW = cols * outW;
  const sheetH = rows * outH;
  const sheetBuf = Buffer.alloc(sheetW * sheetH * 4, 0);
  for (const { buf, r, c } of normalizedCells) {
    const ox = c * outW;
    const oy = r * outH;
    for (let j = 0; j < outH; j++) {
      const srcOffset = j * outW * 4;
      const dstOffset = ((oy + j) * sheetW + ox) * 4;
      buf.copy(sheetBuf, dstOffset, srcOffset, srcOffset + outW * 4);
    }
  }
  await sharp(sheetBuf, { raw: { width: sheetW, height: sheetH, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(join(outDir, 'sheet.png'));
  console.log(`✓ sheet.png (${sheetW}×${sheetH}, 셀당 ${outW}×${outH})`);

  // manifest
  const manifest = {
    image: 'sheet.png',
    imageWidth: cols * outW,
    imageHeight: rows * outH,
    originalWidth: W,
    originalHeight: H,
    cols,
    rows,
    frameWidth: outW,
    frameHeight: outH,
    normalized: normalize,
    rowLabels: labelsRows,
    frames: framesGrid,
    cells: cellInfos.map(({ r, c, region, bbox }) => ({
      r, c,
      region,
      bbox: bbox || null,
    })),
    generatedAt: new Date().toISOString(),
  };
  await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`✓ manifest.json`);
  console.log(`완료: ${outDir}`);
}

main().catch((err) => {
  console.error('[slice-sprite] 실패:', err.stack || err.message);
  process.exit(1);
});
