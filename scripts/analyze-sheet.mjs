#!/usr/bin/env node
/**
 * 스프라이트 시트 진단: 가로/세로 white-space 밴드를 찾아 실제 행/열 경계를 추정.
 * 사용: node scripts/analyze-sheet.mjs <input.png> [threshold=245]
 */
import sharp from 'sharp';

const input = process.argv[2];
const threshold = Number(process.argv[3] ?? 245);
if (!input) {
  console.error('사용: node scripts/analyze-sheet.mjs <input.png> [threshold]');
  process.exit(1);
}

const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;

function rowBright(y) {
  let sum = 0;
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
  }
  return sum / W;
}

function colBright(x) {
  let sum = 0;
  for (let y = 0; y < H; y++) {
    const i = (y * W + x) * 4;
    sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
  }
  return sum / H;
}

function findBands(getBright, total) {
  const isWhite = [];
  for (let i = 0; i < total; i++) isWhite.push(getBright(i) >= threshold);

  const bands = [];
  let start = null;
  for (let i = 0; i < total; i++) {
    if (isWhite[i] && start === null) start = i;
    else if (!isWhite[i] && start !== null) {
      bands.push({ start, end: i - 1, length: i - start });
      start = null;
    }
  }
  if (start !== null) bands.push({ start, end: total - 1, length: total - start });
  return bands;
}

function findContentBands(getBright, total) {
  const isContent = [];
  for (let i = 0; i < total; i++) isContent.push(getBright(i) < threshold);

  const bands = [];
  let start = null;
  for (let i = 0; i < total; i++) {
    if (isContent[i] && start === null) start = i;
    else if (!isContent[i] && start !== null) {
      bands.push({ start, end: i - 1, length: i - start });
      start = null;
    }
  }
  if (start !== null) bands.push({ start, end: total - 1, length: total - start });
  return bands;
}

console.log(`이미지: ${input} (${W}×${H}), threshold=${threshold}`);
console.log();

console.log('=== 세로 방향 content 밴드 (행) ===');
const rowBands = findContentBands(rowBright, H);
for (const b of rowBands) console.log(`  y=${b.start}..${b.end}  (길이 ${b.length})`);

console.log();
console.log('=== 가로 방향 content 밴드 (열) ===');
const colBands = findContentBands(colBright, W);
for (const b of colBands) console.log(`  x=${b.start}..${b.end}  (길이 ${b.length})`);

console.log();
console.log('=== 세로 whitespace 밴드 ===');
const rowWhite = findBands(rowBright, H);
for (const b of rowWhite) console.log(`  y=${b.start}..${b.end}  (길이 ${b.length})`);
