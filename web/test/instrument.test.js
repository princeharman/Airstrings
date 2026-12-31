import assert from "node:assert/strict";
import test from "node:test";
import {
  SCALE_NOTES,
  advanceStringGesture,
  areBothPalmsOpen,
  distanceBetween,
  frequencyForMidi,
  isOpenPalm,
  noteForLength,
  noteName,
  segmentIntersection,
} from "../src/instrument.js";

test("the playable range contains 24 notes from the five-note scale", () => {
  assert.equal(SCALE_NOTES.length, 24);
  assert.deepEqual(
    [...new Set(SCALE_NOTES.map((note) => note % 12))],
    [0, 2, 3, 7, 8],
  );
});

test("longer strings map to lower notes and lengths clamp to the range", () => {
  assert.ok(noteForLength(600) < noteForLength(180));
  assert.equal(noteForLength(900), noteForLength(640));
  assert.equal(noteForLength(20), noteForLength(140));
});

test("two pinches draw a string and release leaves it suspended", () => {
  const first = { x: 100, y: 120 };
  const second = { x: 400, y: 120 };
  const drawing = advanceStringGesture(null, [first, second]);
  assert.deepEqual(drawing.draft, { start: first, end: second });
  assert.equal(drawing.released, null);

  const released = advanceStringGesture(drawing.draft, []);
  assert.equal(released.draft, null);
  assert.deepEqual(released.released, {
    start: first,
    end: second,
    midiNote: noteForLength(300),
  });
});

test("a pinch pair too close together does not leave a string", () => {
  const drawing = advanceStringGesture(
    null,
    [{ x: 100, y: 120 }, { x: 150, y: 120 }],
  );
  assert.deepEqual(advanceStringGesture(drawing.draft, []), {
    draft: null,
    released: null,
  });
});

test("clearing requires two hands with every finger extended", () => {
  const makeHand = (open) => {
    const landmarks = Array.from({ length: 21 }, () => ({
      x: 0,
      y: 0,
      z: 0,
    }));
    for (const [tipIndex, jointIndex] of [[4, 3], [8, 6], [12, 10], [16, 14], [20, 18]]) {
      landmarks[jointIndex] = { x: 0.2, y: 0.1, z: 0 };
      landmarks[tipIndex] = {
        x: open ? 0.36 : 0.12,
        y: open ? 0.25 : 0.08,
        z: 0,
      };
    }
    return landmarks;
  };
  const openHand = makeHand(true);
  const fist = makeHand(false);

  assert.equal(isOpenPalm(openHand), true);
  assert.equal(isOpenPalm(fist), false);
  assert.equal(areBothPalmsOpen([openHand]), false);
  assert.equal(areBothPalmsOpen([openHand, openHand]), true);
  assert.equal(areBothPalmsOpen([openHand, fist]), false);
});

test("note and frequency helpers use equal-tempered MIDI pitch", () => {
  assert.equal(noteName(60), "C4");
  assert.equal(noteName(63), "E♭4");
  assert.ok(Math.abs(frequencyForMidi(69) - 440) < 1e-9);
});

test("a fingertip path returns its crossing point on a string", () => {
  assert.deepEqual(
    segmentIntersection(
      { x: 50, y: 20 },
      { x: 50, y: 80 },
      { x: 20, y: 50 },
      { x: 80, y: 50 },
    ),
    { x: 50, y: 50 },
  );
  assert.equal(
    segmentIntersection(
      { x: 10, y: 10 },
      { x: 20, y: 10 },
      { x: 30, y: 0 },
      { x: 30, y: 20 },
    ),
    null,
  );
});

test("distance helper measures endpoint separation", () => {
  assert.equal(distanceBetween({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
});
