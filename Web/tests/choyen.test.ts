import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, offsetRange, textBounds } from '../src/choyen/renderer.js';
import { isStandalone, sectionFromHash } from '../src/ui/standalone.js';

const red = { left: -24, top: -100, right: 468, bottom: 30 };
const silver = { left: -15, top: -102, right: 390, bottom: 31 };

test('each generator deep link is distinct and unknown hashes go back to the editor', () => {
  for (const id of ['art', 'kaomoji', 'choyen']) assert.equal(sectionFromHash('#' + id), id);
  for (const hash of ['#constructor', '#__proto__', '#styles', '#choyen2', 'choyen', '']) assert.equal(sectionFromHash(hash), null);
  assert.equal(isStandalone('transformations'), false);
});

test('single-line images drop unused space and empty input has no export', () => {
  assert.equal(layout(null, null, 200), null);
  for (const row of [red, silver]) {
    const result = layout(null, row, 200)!;
    assert.deepEqual(result, layout(row, null, -700));
    assert.equal(result.width, row.right - row.left);
    assert.equal(result.height, row.bottom - row.top);
    assert.equal(result.scale, 2);
  }
});

test('both ends of the horizontal slider keep every stroke inside the export', () => {
  const { min, max } = offsetRange(red, silver);
  for (const dx of [min, -20, 0, 200, max]) {
    const box = layout(red, silver, dx)!;
    assert.equal(box.x, dx);
    assert.equal(box.y, 130);
    assert.equal(box.left, Math.min(red.left, silver.left + dx));
    assert.equal(box.left + box.width, Math.max(red.right, silver.right + dx));
    assert.equal(box.top + box.height, silver.bottom + box.y);
  }
});

test('overhangs, accents, and long inputs preserve their bounds at a safe raster size', () => {
  const wide = textBounds({ actualBoundingBoxLeft: 6, actualBoundingBoxRight: 16000,
    actualBoundingBoxAscent: 120, actualBoundingBoxDescent: 32 });
  assert.deepEqual(wide, { left: -41, right: 16074, top: -140, bottom: 52 });
  const box = layout(wide, wide, offsetRange(wide, wide).max)!;
  assert.ok(box.scale * box.width <= 8192);
  assert.ok(box.y > 130);
});

test('long upper and lower lines can move past one another before scaling', () => {
  const long = { ...red, right: 3155 };
  const right = offsetRange(long, silver);
  assert.equal(right.max, 3170);
  assert.equal(right.max + silver.left, long.right);
  const left = offsetRange(red, long);
  assert.equal(left.min + long.right, red.left);
  assert.equal(layout(red, null, 200)?.range, null);
  assert.equal(layout(long, silver, long.right - silver.right)?.width, 3179);
});

test('manual offsets beyond the measured range keep both rows inside the PNG', () => {
  for (const offset of [-6500, 7500]) {
    const box = layout(red, silver, offset)!;
    assert.equal(box.x, offset);
    assert.ok(box.left <= red.left && box.left <= offset + silver.left);
    assert.ok(box.left + box.width >= Math.max(red.right, silver.right + offset));
    assert.ok(box.width * box.scale <= 8192);
  }
});
