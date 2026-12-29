import time
from .config import SPEED_THRESHOLD, PLUCK_COOLDOWN_SECONDS


def segments_intersect(a, b, c, d):
    def cross(u, v):
        return u[0] * v[1] - u[1] * v[0]

    def on_segment(p, q, r):
        eps = 1e-9
        return (
            min(p[0], r[0]) - eps <= q[0] <= max(p[0], r[0]) + eps
            and min(p[1], r[1]) - eps <= q[1] <= max(p[1], r[1]) + eps
        )

    ab = (b[0] - a[0], b[1] - a[1])
    cd = (d[0] - c[0], d[1] - c[1])
    ac = (c[0] - a[0], c[1] - a[1])
    ad = (d[0] - a[0], d[1] - a[1])
    ca = (a[0] - c[0], a[1] - c[1])
    cb = (b[0] - c[0], b[1] - c[1])
    ab_ac = cross(ab, ac)
    ab_ad = cross(ab, ad)
    cd_ca = cross(cd, ca)
    cd_cb = cross(cd, cb)
    eps = 1e-9
    if (
        -eps <= ab_ac <= eps
        or -eps <= ab_ad <= eps
        or -eps <= cd_ca <= eps
        or -eps <= cd_cb <= eps
    ):
        return (
            (abs(ab_ac) <= eps and on_segment(a, c, b))
            or (abs(ab_ad) <= eps and on_segment(a, d, b))
            or (abs(cd_ca) <= eps and on_segment(c, a, d))
            or (abs(cd_cb) <= eps and on_segment(c, b, d))
        )
    return ab_ac * ab_ad <= 0 and cd_ca * cd_cb <= 0


segment_crosses_segment = segments_intersect
segment_intersects = segments_intersect


def fingertip_speed(previous, current):
    return ((current[0] - previous[0]) ** 2 + (current[1] - previous[1]) ** 2) ** 0.5


def normalized_strength(speed, fast_speed=60.0):
    if speed <= 15.0:
        return 0.0
    return max(0.0, min(1.0, speed / fast_speed))


class PluckDetector:
    def __init__(self, cooldown_seconds=PLUCK_COOLDOWN_SECONDS, minimum_speed=SPEED_THRESHOLD):
        self.cooldown_seconds = cooldown_seconds
        self.minimum_speed = minimum_speed
        self._previous = {}
        self._last_pluck_time = {}

    def detect(self, hands, strings):
        now = time.monotonic()
        events = []
        for hand_index, fingertips in enumerate(hands):
            for finger_index, point in enumerate(fingertips):
                point_id = (hand_index, finger_index)
                previous = self._previous.get(point_id)
                if previous is None:
                    continue
                speed = fingertip_speed(previous, point)
                if speed <= self.minimum_speed:
                    continue
                strength = normalized_strength(speed)
                for string_index, string in enumerate(strings):
                    if segments_intersect(
                        previous,
                        point,
                        string[0],
                        string[1],
                    ):
                        last = self._last_pluck_time.get(string_index)
                        if last is None or now - last >= self.cooldown_seconds:
                            self._last_pluck_time[string_index] = now
                            events.append((string_index, strength))
        next_previous = {}
        for hand_index, fingertips in enumerate(hands):
            for finger_index, point in enumerate(fingertips):
                next_previous[(hand_index, finger_index)] = point
        self._previous = next_previous
        return events
