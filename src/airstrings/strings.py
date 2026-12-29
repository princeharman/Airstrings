import time
from .config import SCALES, DEFAULT_SCALE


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


class StringCrossingDetector:
    """Detects stable upward/downward crossings of horizontal virtual strings."""

    def __init__(self, string_count, threshold_pixels, cooldown_seconds):
        self.string_count = string_count
        self.threshold_pixels = threshold_pixels
        self.cooldown_seconds = cooldown_seconds
        self._previous_y = None
        self._last_pluck_time = [0.0] * string_count

    def string_positions(self, height, top_ratio=0.32, bottom_ratio=0.82):
        top = int(height * top_ratio)
        bottom = int(height * bottom_ratio)
        if bottom <= top:
            bottom = top + 1
        return [
            int(top + (bottom - top) * index / (self.string_count - 1))
            for index in range(self.string_count)
        ]

    def detect(self, fingertips, string_y_positions):
        if len(fingertips) != 1:
            self._previous_y = None
            return []

        x, y, _visibility = fingertips[0]
        if self._previous_y is None:
            self._previous_y = y
            return []

        previous_y = self._previous_y
        self._previous_y = y
        now = time.monotonic()

        plucked = []
        for index, string_y in enumerate(string_y_positions):
            crossed = (
                previous_y - self.threshold_pixels <= string_y
                <= y + self.threshold_pixels
            ) or (
                y - self.threshold_pixels <= string_y
                <= previous_y + self.threshold_pixels
            )
            moved_across = (previous_y - string_y) * (y - string_y) <= 0

            if crossed and moved_across:
                if now - self._last_pluck_time[index] >= self.cooldown_seconds:
                    self._last_pluck_time[index] = now
                    plucked.append((index, x, y))
        return plucked
from .config import SCALES, DEFAULT_SCALE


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
