import random

import numpy as np

from airstrings.effects import StringSparkEffect


def test_string_spark_burst_draws_and_expires():
    effect = StringSparkEffect(rng=random.Random(3))
    effect.spawn((20, 100), (180, 100), (100, 100), 1.0)

    burst = effect.bursts[0]
    assert 30 <= len(burst["particles"]) <= 60
    assert 0.0 <= burst["strike_position"] <= 1.0

    frame = np.zeros((200, 200, 3), dtype=np.uint8)
    effect.draw(frame, 1.05)
    assert np.any(frame)

    expired_frame = np.zeros_like(frame)
    effect.draw(expired_frame, 1.4)
    assert not np.any(expired_frame)
    assert effect.bursts == []
