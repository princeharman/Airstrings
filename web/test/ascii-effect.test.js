import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_PARAMS,
  RENDER_MODES,
  adjustRgb,
  liftLowLightRgb,
  luminance,
} from "../src/ascii-effect.js";

const neutralAdjustments = {
  ...DEFAULT_PARAMS,
  brightness: 0,
  contrast: 100,
  saturation: 100,
  grayscale: 0,
  tintOpacity: 0,
  toneCurve: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
};

test("the renderer exposes every requested shape mode", () => {
  assert.deepEqual(RENDER_MODES, [
    "characters", "dither", "mosaic", "pixel", "dots", "cross", "diamond",
    "voxel", "lego", "mixed", "lines", "diagonal", "braille", "disco",
    "hexdump", "matrix", "rings", "hearts", "stars", "hexagons",
    "triangles", "bubbles", "hatch", "contour", "halfblocks",
  ]);
});

test("color adjustments preserve the source when configured as neutral", () => {
  assert.deepEqual(adjustRgb([31, 127, 219], neutralAdjustments), [31, 127, 219]);
});

test("invert and tone curves change sampled luminance before rendering", () => {
  const inverted = adjustRgb([0, 127, 255], { ...neutralAdjustments, invert: true });
  assert.deepEqual(inverted, [255, 128, 0]);

  const lifted = adjustRgb([64, 64, 64], {
    ...neutralAdjustments,
    toneCurve: [{ x: 0, y: 0 }, { x: 0.25, y: 0.8 }, { x: 1, y: 1 }],
  });
  assert.ok(luminance(...lifted) > 180);
});

test("dark source details are lifted without changing properly exposed colors", () => {
  const lifted = liftLowLightRgb([6, 6, 6], 6);
  assert.ok(luminance(...lifted) > 90);
  assert.deepEqual(liftLowLightRgb([0, 0, 0], 6), [0, 0, 0]);
  assert.deepEqual(liftLowLightRgb([6, 6, 6], 60), [6, 6, 6]);
});
