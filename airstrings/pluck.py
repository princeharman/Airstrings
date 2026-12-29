import time


def segments_intersect(a, b, c, d):
    def cross(u, v):
        return u[0] * v[1] - u[1] * v[0]

    ab = (b[0] - a[0], b[1] - a[1])
    ac = (c[0] - a[0], c[1] - a[1])
    ad = (d[0] - a[0], d[1] - a[1])
    cd = (d[0] - c[0], d[1] - c[1])
    ca = (a[0] - c[0], a[1] - c[1])
    cb = (b[0] - c[0], b[1] - c[1])
    eps = 1e-9
    ab_ac = cross(ab, ac)
    ab_ad = cross(ab, ad)
    cd_ca = cross(cd, ca)
    cd_cb = cross(cd, cb)
    return ab_ac * ab_ad <= eps and cd_ca * cd_cb <= eps


def segment_intersection_point(a, b, c, d):
    ab = (b[0] - a[0], b[1] - a[1])
    cd = (d[0] - c[0], d[1] - c[1])
    denominator = ab[0] * cd[1] - ab[1] * cd[0]
    if abs(denominator) < 1e-9:
        return None

    offset = (c[0] - a[0], c[1] - a[1])
    along_ab = (offset[0] * cd[1] - offset[1] * cd[0]) / denominator
    along_cd = (offset[0] * ab[1] - offset[1] * ab[0]) / denominator
    if not (0 <= along_ab <= 1 and 0 <= along_cd <= 1):
        return None

    return (
        round(a[0] + along_ab * ab[0]),
        round(a[1] + along_ab * ab[1]),
    )


def detects_crossing(previous_y, current_y, string_y, threshold_pixels=12):
    crossed_band = (
        previous_y - threshold_pixels <= string_y
        <= current_y + threshold_pixels
    ) or (
        current_y - threshold_pixels <= string_y
        <= previous_y + threshold_pixels
    )
    moved_across = (previous_y - string_y) * (current_y - string_y) <= 0
    return crossed_band and moved_across


class StringCrossingDetector:
    def __init__(self, string_count=6, threshold_pixels=12, cooldown_seconds=0.12):
        self.string_count = string_count
        self.threshold_pixels = threshold_pixels
        self.cooldown_seconds = cooldown_seconds
        self._previous_y = None
        self._last_pluck_time = [0.0] * string_count

    def string_positions(self, height, top_ratio=0.32, bottom_ratio=0.82):
        top = int(height * top_ratio)
        bottom = int(height * bottom_ratio)
        return [
            int(top + (bottom - top) * index / (self.string_count - 1))
            for index in range(self.string_count)
        ]

    def detect(self, fingertips, string_y_positions):
        if len(fingertips) != 1:
            self._previous_y = None
            return []

        _x, y, *_rest = fingertips[0]
        if self._previous_y is None:
            self._previous_y = y
            return []

        previous_y = self._previous_y
        self._previous_y = y
        now = time.monotonic()
        plucked = []

        for index, string_y in enumerate(string_y_positions):
            if detects_crossing(
                previous_y,
                y,
                string_y,
                self.threshold_pixels,
            ) and now - self._last_pluck_time[index] >= self.cooldown_seconds:
                self._last_pluck_time[index] = now
                plucked.append((index, _x, y))
        return plucked
