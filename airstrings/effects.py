import random

import cv2
import numpy as np


class StringSparkEffect:
    def __init__(self, rng=None, max_sparks_per_frame=240):
        self.rng = rng or random.Random()
        self.max_sparks_per_frame = max_sparks_per_frame
        self.bursts = []

    def spawn(self, start, end, cross_point, now, strength=1.0):
        start = np.asarray(start, dtype=float)
        end = np.asarray(end, dtype=float)
        direction = end - start
        length = np.linalg.norm(direction)
        if length == 0:
            return

        strike = np.asarray(cross_point, dtype=float) - start
        strike_position = float(
            np.clip(np.dot(strike, direction) / (length * length), 0.0, 1.0)
        )
        count = self.rng.randint(30, 60)
        particles = [
            {
                "side": self.rng.choice((-1, 1)),
                "offset": self.rng.uniform(-10.0, 10.0),
                "speed": self.rng.uniform(45.0, 190.0),
                "delay": self.rng.uniform(0.0, 0.035),
                "duration": self.rng.uniform(0.15, 0.3),
                "normal_side": self.rng.choice((-1, 1)),
            }
            for _ in range(count)
        ]
        self.bursts.append({
            "start": start,
            "end": end,
            "tangent": direction / length,
            "normal": np.array((-direction[1], direction[0])) / length,
            "strike_position": strike_position,
            "started": now,
            "until": now + 0.34,
            "strength": strength,
            "particles": particles,
        })

    def draw(self, frame, now):
        outer_glow = np.zeros_like(frame)
        inner_glow = np.zeros_like(frame)
        cores = np.zeros_like(frame)
        active = []
        drawn = 0
        max_fade = 0.0

        for burst in self.bursts:
            if now >= burst["until"]:
                continue
            active.append(burst)
            for particle in burst["particles"]:
                if drawn >= self.max_sparks_per_frame:
                    break
                age = now - burst["started"] - particle["delay"]
                if age < 0 or age >= particle["duration"]:
                    continue

                distance = (
                    particle["offset"] + particle["side"] * particle["speed"] * age
                )
                position = burst["strike_position"] + distance / np.linalg.norm(
                    burst["end"] - burst["start"]
                )
                if position < 0.0 or position > 1.0:
                    continue

                fade = 1.0 - age / particle["duration"]
                max_fade = max(max_fade, fade * burst["strength"])
                origin = burst["start"] + (
                    burst["tangent"] * position
                    * np.linalg.norm(burst["end"] - burst["start"])
                )
                angle = self.rng.uniform(-0.55, 0.55)
                direction = (
                    burst["normal"] * particle["normal_side"] * np.cos(angle)
                    + burst["tangent"] * np.sin(angle)
                )
                length = self.rng.uniform(8.0, 23.0)
                segment_count = self.rng.randint(3, 5)
                points = [origin]
                for segment in range(1, segment_count):
                    progress = segment / segment_count
                    jitter = self.rng.uniform(-4.0, 4.0)
                    points.append(
                        origin
                        + direction * length * progress
                        + burst["tangent"] * jitter
                    )
                points.append(origin + direction * length)
                polyline = np.rint(points).astype(np.int32)

                cv2.polylines(
                    outer_glow,
                    [polyline],
                    False,
                    (255, 75, 25),
                    6,
                    cv2.LINE_AA,
                )
                cv2.polylines(
                    inner_glow,
                    [polyline],
                    False,
                    (255, 205, 115),
                    3,
                    cv2.LINE_AA,
                )
                cv2.polylines(
                    cores,
                    [polyline],
                    False,
                    (255, 255, 255),
                    1,
                    cv2.LINE_AA,
                )
                drawn += 1

        self.bursts = active
        if max_fade:
            for layer, alpha in (
                (outer_glow, 0.35 * max_fade),
                (inner_glow, 0.55 * max_fade),
                (cores, 0.9 * max_fade),
            ):
                cv2.addWeighted(
                    layer, alpha, frame, 1.0 - alpha, 0, dst=frame
                )
