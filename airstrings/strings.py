import cv2
import numpy as np
from dataclasses import dataclass
from .config import (
    SCALES,
    DEFAULT_SCALE,
    STRETCH_MIN_PX,
    STRETCH_ARM_FRAMES,
    STRING_RESIZE_RADIUS,
    PLUCK_EFFECT_AMPLITUDE,
    PLUCK_EFFECT_DURATION_MS,
)

from .pluck import StringCrossingDetector


@dataclass
class StringRecord:
    start: tuple
    end: tuple
    flash: int = 0
    pitch: float = 110.0


PENTATONIC_PITCHES = (
    110.00, 130.81, 146.83, 164.81, 196.00,
    220.00, 261.63, 293.66, 329.63, 392.00, 440.00,
)


def pitch_for_midpoint(midpoint_y, frame_height):
    if frame_height <= 0:
        return PENTATONIC_PITCHES[0]
    normalized = max(0.0, min(1.0, midpoint_y / frame_height))
    index = round(normalized * (len(PENTATONIC_PITCHES) - 1))
    return PENTATONIC_PITCHES[-1 - index]


def plucked_string_points(start, end, cross_point, elapsed_seconds, strength=1.0):
    start_point = np.asarray(start, dtype=float)
    end_point = np.asarray(end, dtype=float)
    direction = end_point - start_point
    length_squared = float(np.dot(direction, direction))
    if length_squared == 0:
        return np.rint(np.vstack((start_point, end_point))).astype(np.int32)

    cross = np.asarray(cross_point, dtype=float) - start_point
    strike_position = float(np.clip(np.dot(cross, direction) / length_squared, 0, 1))
    positions = np.linspace(0.0, 1.0, 49)
    line = start_point + positions[:, None] * direction
    normal = np.array((-direction[1], direction[0])) / np.sqrt(length_squared)
    distance = np.abs(positions - strike_position)
    duration = PLUCK_EFFECT_DURATION_MS / 1000.0
    fade = max(0.0, 1.0 - elapsed_seconds / duration)
    phase = 2 * np.pi * (distance * 5.0 - elapsed_seconds * 8.0)
    envelope = np.sin(np.pi * positions) * np.sin(phase)
    displacement = (
        PLUCK_EFFECT_AMPLITUDE * strength * fade**2 * envelope
    )
    line += displacement[:, None] * normal
    return np.rint(line).astype(np.int32)


class StringStore:
    def __init__(self, max_strings=8):
        self.max_strings = max_strings
        self.strings = []

    def add(self, start, end, frame_height):
        pitch = pitch_for_midpoint((start[1] + end[1]) / 2, frame_height)
        record = StringRecord(start, end, 0, pitch)
        self.strings.append(record)
        if len(self.strings) > self.max_strings:
            self.strings.pop(0)
        return record

    def clear(self):
        self.strings.clear()


class StretchGesture:
    def __init__(self, min_distance=STRETCH_MIN_PX, string_store=None):
        self.min_distance = min_distance
        self.string_store = string_store or StringStore()
        self.live = None
        self.live_record = None
        self._armed = False
        self._initial_distance = None
        self._stable_frames = 0
        self._creation_locked = False

    def update(self, fingertips, frame_height):
        if fingertips is None or len(fingertips) < 2:
            self.live = None
            self.live_record = None
            self._armed = False
            self._initial_distance = None
            self._stable_frames = 0
            self._creation_locked = False
            return None, None

        point_a = fingertips[0]
        point_b = fingertips[1]
        distance = (
            (point_a[0] - point_b[0]) ** 2
            + (point_a[1] - point_b[1]) ** 2
        ) ** 0.5

        if distance >= self.min_distance:
            if self._initial_distance is None:
                self._initial_distance = distance
                self._stable_frames = 1
            else:
                self._stable_frames += 1

            if not self._armed and self._stable_frames >= STRETCH_ARM_FRAMES:
                self._armed = True

            if self._armed and self.live_record is None and not self._creation_locked:
                self.live_record = self.string_store.add(
                    point_a,
                    point_b,
                    frame_height,
                )
                self._creation_locked = True
            elif self._armed and self.live_record is not None:
                self.live_record.start = point_a
                self.live_record.end = point_b
                self.live_record.pitch = pitch_for_midpoint(
                    (point_a[1] + point_b[1]) / 2,
                    frame_height,
                )
            if self.live_record is not None:
                self.live = (self.live_record.start, self.live_record.end)
                return self.live, self.live_record
            return None, None

        self.live = None
        self.live_record = None
        self._armed = False
        self._initial_distance = None
        self._stable_frames = 0
        return None, None


class ScaleSwitcher:
    def __init__(self, scale_id=DEFAULT_SCALE):
        self.scale_id = scale_id if scale_id in SCALES else DEFAULT_SCALE

    def set_scale(self, scale_id):
        if scale_id in SCALES:
            self.scale_id = scale_id
            return True
        return False

    def notes(self):
        return SCALES[self.scale_id]

    def note_for_string(self, string_index, string_count=6):
        notes = self.notes()
        if string_count <= 1:
            return notes[0]
        position = round(string_index * (len(notes) - 1) / (string_count - 1))
        return notes[position]


def string_positions(height, count=6, top_ratio=0.32, bottom_ratio=0.82):
    top = int(height * top_ratio)
    bottom = int(height * bottom_ratio)
    return [
        int(top + (bottom - top) * index / (count - 1))
        for index in range(count)
    ]


def draw_strings(frame, positions, active_strings=None, scale_switcher=None):
    del frame, positions, active_strings, scale_switcher
