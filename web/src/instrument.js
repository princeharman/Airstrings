const PENTATONIC_STEPS = [0, 2, 3, 7, 8];
const STARTING_MIDI_NOTE = 36;

export const SCALE_NOTES = Array.from({ length: 24 }, (_, index) => {
  const octave = Math.floor(index / PENTATONIC_STEPS.length);
  const step = PENTATONIC_STEPS[index % PENTATONIC_STEPS.length];
  return STARTING_MIDI_NOTE + octave * 12 + step;
});

export const NOTE_NAMES = [
  "C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B",
];

export function noteName(midiNote) {
  const pitch = NOTE_NAMES[midiNote % 12];
  const octave = Math.floor(midiNote / 12) - 1;
  return `${pitch}${octave}`;
}

export function frequencyForMidi(midiNote) {
  return 440 * 2 ** ((midiNote - 69) / 12);
}

export function noteForLength(length, minLength = 140, maxLength = 640) {
  const span = Math.max(1, maxLength - minLength);
  const normalized = Math.min(1, Math.max(0, (length - minLength) / span));
  const noteIndex = Math.round((1 - normalized) * (SCALE_NOTES.length - 1));
  return SCALE_NOTES[noteIndex];
}

export function advanceStringGesture(draft, pinches, minimumLength = 70) {
  if (pinches.length >= 2) {
    return {
      draft: { start: pinches[0], end: pinches[1] },
      released: null,
    };
  }
  if (draft === null) return { draft: null, released: null };
  if (distanceBetween(draft.start, draft.end) < minimumLength) {
    return { draft: null, released: null };
  }
  return {
    draft: null,
    released: {
      start: draft.start,
      end: draft.end,
      midiNote: noteForLength(distanceBetween(draft.start, draft.end)),
    },
  };
}

export function distanceBetween(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function distance3d(a, b) {
  return Math.hypot(
    b.x - a.x,
    b.y - a.y,
    (b.z ?? 0) - (a.z ?? 0),
  );
}

export function isOpenPalm(landmarks) {
  if (!landmarks || landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const fingerJoints = [
    [4, 3],
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  return fingerJoints.every(([tipIndex, jointIndex]) => (
    distance3d(wrist, landmarks[tipIndex])
      > distance3d(wrist, landmarks[jointIndex]) * 1.12
  ));
}

export function areBothPalmsOpen(hands) {
  return hands.length === 2 && hands.every(isOpenPalm);
}

export function segmentIntersection(start, end, lineStart, lineEnd) {
  const movement = { x: end.x - start.x, y: end.y - start.y };
  const line = { x: lineEnd.x - lineStart.x, y: lineEnd.y - lineStart.y };
  const denominator = movement.x * line.y - movement.y * line.x;
  if (Math.abs(denominator) < 1e-8) return null;

  const offset = { x: lineStart.x - start.x, y: lineStart.y - start.y };
  const alongMovement = (offset.x * line.y - offset.y * line.x) / denominator;
  const alongLine = (offset.x * movement.y - offset.y * movement.x) / denominator;
  if (
    alongMovement < 0 || alongMovement > 1
    || alongLine < 0 || alongLine > 1
  ) {
    return null;
  }
  return {
    x: start.x + movement.x * alongMovement,
    y: start.y + movement.y * alongMovement,
  };
}
