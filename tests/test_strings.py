from airstrings.strings import (
    StringCrossingDetector,
    ScaleSwitcher,
    plucked_string_points,
)
from airstrings.config import SCALES, DEFAULT_SCALE
import numpy as np


def test_string_positions_are_evenly_spaced():
    detector = StringCrossingDetector(6, 12, 0.12)
    positions = detector.string_positions(720)
    assert len(positions) == 6
    assert positions == sorted(positions)
    assert positions[0] == 230
    assert positions[-1] == 590


def test_crossing_triggers_one_string():
    detector = StringCrossingDetector(6, 12, 0.12)
    positions = detector.string_positions(720)
    assert detector.detect([(640, 220, 1.0)], positions) == []
    plucked = detector.detect([(640, 240, 1.0)], positions)
    assert len(plucked) == 1
    assert plucked[0][0] == 0


def test_missing_hand_does_not_pluck():
    detector = StringCrossingDetector(6, 12, 0.12)
    positions = detector.string_positions(720)
    detector.detect([(640, 220, 1.0)], positions)
    assert detector.detect([], positions) == []


def test_scale_switcher_has_four_scales_and_defaults_to_one():
    switcher = ScaleSwitcher()
    assert switcher.scale_id == DEFAULT_SCALE
    assert set(SCALES) == {"1", "2", "3", "4"}
    assert len(SCALES["1"]) == 11
    assert len(SCALES["4"]) == 15


def test_scale_switcher_changes_notes():
    switcher = ScaleSwitcher()
    assert switcher.set_scale("2")
    assert switcher.notes()[0] == "A2"
    assert switcher.note_for_string(5, 6) == "A4"


def test_plucked_string_wave_moves_interior_and_keeps_ends_anchored():
    points = plucked_string_points(
        (0, 100),
        (200, 100),
        (100, 100),
        elapsed_seconds=0.03,
    )
    settled = plucked_string_points(
        (0, 100),
        (200, 100),
        (100, 100),
        elapsed_seconds=0.25,
    )

    assert tuple(points[0]) == (0, 100)
    assert tuple(points[-1]) == (200, 100)
    assert np.max(np.abs(points[:, 1] - 100)) > 1
    assert np.max(np.abs(settled[:, 1] - 100)) < np.max(
        np.abs(points[:, 1] - 100)
    )
