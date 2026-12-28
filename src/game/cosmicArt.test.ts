import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAYER_4X4,
  COSMIC_PALETTE,
  hexToRgb,
  pickDitheredIndex,
  sampleBayerThreshold,
} from './cosmicArt';

test('Bayer 4x4 matrix contains every integer 0..15 exactly once', () => {
  const flat = BAYER_4X4.flat().slice().sort((a, b) => a - b);
  assert.deepEqual(flat, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
});

test('sampleBayerThreshold stays inside (0, 1) and tiles every 4 pixels', () => {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const v = sampleBayerThreshold(x, y);
      assert.ok(v > 0 && v < 1, `Threshold ${v} out of range`);
      assert.equal(v, sampleBayerThreshold(x + 4, y + 4));
    }
  }
});

test('pickDitheredIndex clamps endpoints and produces mixed stipple midtones', () => {
  assert.equal(pickDitheredIndex(0, 0, 0, 3), 0);
  assert.equal(pickDitheredIndex(1, 3, 3, 3), 2);
  let sawLow = false;
  let sawHigh = false;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const idx = pickDitheredIndex(0.25, x, y, 3);
      if (idx === 0) sawLow = true;
      if (idx === 1) sawHigh = true;
    }
  }
  assert.equal(sawLow && sawHigh, true, 'Expected 50% stipple mix between stops 0 and 1');
});

test('hexToRgb parses deep void indigo palette colors accurately', () => {
  assert.deepEqual(hexToRgb(COSMIC_PALETTE.voidDeep), { r: 14, g: 8, b: 23 });
  assert.deepEqual(hexToRgb(COSMIC_PALETTE.gold), { r: 244, g: 200, b: 66 });
  assert.deepEqual(hexToRgb(COSMIC_PALETTE.cyan), { r: 45, g: 226, b: 230 });
});
